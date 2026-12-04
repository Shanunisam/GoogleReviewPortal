import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { adminAudit, locations, payments, subscriptions } from "@/db/schema";
import type { EmailMessage } from "@/lib/email";
import { getEntitlements, recordPayment } from "@/server/billing";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { saveFeedback, startSession, type SaveResult } from "@/server/feedback";
import { notifyNewFeedback } from "@/server/notify";
import { allocateQrBatch, createQrBatch, setQrStatus } from "@/server/qr";
import { createDraft } from "@/server/review-draft";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const DAY = 86_400_000;
const code = (c: AppError["code"]) => (e: unknown) => e instanceof AppError && e.code === c;
const url = (n: number) => `https://g.page/r/z${n}/review`;

async function setup() {
  const owner = await makeUser();
  const admin = await makeUser({ admin: true });
  const b = await createBusinessWithOwner(owner, { name: "Cafe <b>x</b>", category: "restaurant" });
  return { owner, admin, b };
}

describe("step 3 review fixes", () => {
  it("never exceeds the location limit under concurrent adds", async () => {
    const { owner, b } = await setup();
    await db.update(subscriptions).set({ plan: "growth", status: "active", periodEnd: new Date(Date.now() + 30 * DAY) });
    const results = await Promise.allSettled([1, 2, 3].map((n) => createLocation(owner, b.id, { name: `L${n}`, googleReviewUrl: url(n) })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.$count(locations, eq(locations.businessId, b.id))).toBe(1);
  });

  it("credits every concurrent payment and audits each one", async () => {
    const { admin, b } = await setup();
    const before = (await getEntitlements(b.id)).periodEnd.getTime();
    await Promise.all([1, 2].map(() => recordPayment(admin, b.id, { plan: "growth", months: 1, amountInr: 999, note: "" })));
    const after = (await getEntitlements(b.id)).periodEnd.getTime();
    expect(Math.round((after - before) / DAY)).toBe(60);
    expect(await db.select().from(payments)).toHaveLength(2);
    expect((await db.select().from(adminAudit)).filter((a) => a.action === "payment_recorded")).toHaveLength(2);
  });

  it("gives a lapsed trial only one location", async () => {
    const { b } = await setup();
    expect((await getEntitlements(b.id, new Date(Date.now() + 30 * DAY))).maxLocations).toBe(1);
    expect((await getEntitlements(b.id)).maxLocations).toBe(10);
  });

  it("only allows active or paused when owners change a QR status", async () => {
    const { owner, admin, b } = await setup();
    const { batchId, codes } = await createQrBatch(admin, { name: "B", quantity: 1 });
    await allocateQrBatch(admin, batchId, b.id);
    await expect(setQrStatus(owner, codes[0], "unassigned" as never)).rejects.toSatisfy(code("INVALID"));
    await expect(setQrStatus(owner, codes[0], "bogus" as never)).rejects.toSatisfy(code("INVALID"));
    await expect(setQrStatus(owner, codes[0], "active")).rejects.toSatisfy(code("QR_NOT_ASSIGNABLE"));
    await expect(allocateQrBatch(admin, "nope", b.id)).rejects.toSatisfy(code("NOT_FOUND"));
  });

  it("reports the save result from createDraft so a first low rating can alert", async () => {
    const { owner, b } = await setup();
    const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: url(1) });
    const { token } = await startSession(loc.slug, { language: "en" });
    let saved: SaveResult | undefined;
    await createDraft(token, loc.slug, { rating: 1, tags: [], comment: "", language: "en", tone: "natural" }, undefined, {
      onFeedbackSaved: (r) => (saved = r),
    });
    expect(saved?.shouldNotify).toBe(true);
  });

  it("sends one email per recipient even when two alerts race, with escaped HTML", async () => {
    const { owner, b } = await setup();
    const loc = await createLocation(owner, b.id, { name: "Main <i>", googleReviewUrl: url(1) });
    const { token } = await startSession(loc.slug, { language: "en" });
    const r = await saveFeedback(token, loc.slug, { rating: 1, tags: [], comment: "", kind: "private" });
    const sent: EmailMessage[] = [];
    const sender = { send: async (m: EmailMessage) => void sent.push(m) };
    await Promise.all([notifyNewFeedback(r.responseId, sender), notifyNewFeedback(r.responseId, sender)]);
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain("Main &lt;i&gt;");
    expect(sent[0].html).not.toContain("<i>");
  });
});
