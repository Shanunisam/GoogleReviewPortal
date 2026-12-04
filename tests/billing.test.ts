import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { adminAudit, businesses, notifications, payments, subscriptions } from "@/db/schema";
import { PLANS } from "@/lib/plans";
import { getEntitlements, getPlanForUser, recordPayment } from "@/server/billing";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import type { DraftGenerator } from "@/server/draft-generator";
import { AppError } from "@/server/errors";
import { saveFeedback, startSession } from "@/server/feedback";
import { notifyNewFeedback } from "@/server/notify";
import { createDraft } from "@/server/review-draft";
import { addMember, makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const DAY = 86_400_000;
const code = (c: AppError["code"]) => (e: unknown) => e instanceof AppError && e.code === c;
const url = (n: number) => `https://g.page/r/l${n}/review`;

async function setup() {
  const owner = await makeUser();
  const admin = await makeUser({ admin: true });
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  return { owner, admin, b };
}

async function setPlan(businessId: string, plan: "starter" | "growth" | "pro", status: "trial" | "active", periodEnd: Date) {
  await db.update(subscriptions).set({ plan, status, periodEnd }).where(eq(subscriptions.businessId, businessId));
}

describe("plans and entitlements", () => {
  it("has the PRD prices and limits", () => {
    expect(PLANS.starter).toMatchObject({ priceInr: 499, maxLocations: 1, aiDrafts: false, emailAlerts: false });
    expect(PLANS.growth).toMatchObject({ priceInr: 999, maxLocations: 1, aiDrafts: true, emailAlerts: true });
    expect(PLANS.pro).toMatchObject({ priceInr: 1999, maxLocations: 10, aiDrafts: true, emailAlerts: true });
  });

  it("starts a new business on a 14-day trial with Pro limits, then grace, then lapsed", async () => {
    const { b } = await setup();
    const now = Date.now();
    const e = await getEntitlements(b.id);
    expect(e).toMatchObject({ plan: "pro", state: "trial", maxLocations: 10, aiDrafts: true, emailAlerts: true });
    expect(Math.round((e.periodEnd.getTime() - now) / DAY)).toBe(14);
    expect((await getEntitlements(b.id, new Date(now + 15 * DAY))).state).toBe("grace");
    expect((await getEntitlements(b.id, new Date(now + 15 * DAY))).aiDrafts).toBe(true);
    const lapsed = await getEntitlements(b.id, new Date(now + 22 * DAY));
    expect(lapsed).toMatchObject({ state: "lapsed", aiDrafts: false, emailAlerts: false });
  });

  it("treats a suspended business as having no paid features", async () => {
    const { b } = await setup();
    await db.update(businesses).set({ suspendedAt: new Date() }).where(eq(businesses.id, b.id));
    expect(await getEntitlements(b.id)).toMatchObject({ state: "suspended", aiDrafts: false, emailAlerts: false });
  });

  it("limits locations by plan", async () => {
    const { owner, b } = await setup();
    await setPlan(b.id, "starter", "active", new Date(Date.now() + 30 * DAY));
    await createLocation(owner, b.id, { name: "One", googleReviewUrl: url(1) });
    await expect(createLocation(owner, b.id, { name: "Two", googleReviewUrl: url(2) })).rejects.toSatisfy(code("INVALID"));
    await setPlan(b.id, "pro", "active", new Date(Date.now() + 30 * DAY));
    for (let i = 2; i <= 10; i++) await createLocation(owner, b.id, { name: `L${i}`, googleReviewUrl: url(i) });
    await expect(createLocation(owner, b.id, { name: "L11", googleReviewUrl: url(11) })).rejects.toSatisfy(code("INVALID"));
  });

  it("keeps the customer page working when lapsed but turns off AI drafts and alerts", async () => {
    const { owner, b } = await setup();
    const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: url(1) });
    await setPlan(b.id, "growth", "active", new Date(Date.now() - 10 * DAY));
    const { token } = await startSession(loc.slug, { language: "en" });
    const saved = await saveFeedback(token, loc.slug, { rating: 2, tags: [], comment: "Cold food", kind: "private" });
    let calls = 0;
    const gen: DraftGenerator = { model: "fake", generate: async () => (calls++, { draft: "x", needsMoreDetail: false }) };
    const r = await createDraft(token, loc.slug, { rating: 2, tags: ["food_quality"], comment: "Cold food and slow service", language: "en", tone: "natural" }, gen);
    expect(r).toEqual({ kind: "unavailable" });
    expect(calls).toBe(0);
    const sent: string[] = [];
    await notifyNewFeedback(saved.responseId, { send: async (m) => void sent.push(m.to) });
    expect(sent).toHaveLength(0);
    expect(await db.select().from(notifications)).toHaveLength(0);
  });

  it("starter plan gets no AI drafts or alerts", async () => {
    const { owner, b } = await setup();
    const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: url(1) });
    await setPlan(b.id, "starter", "active", new Date(Date.now() + 30 * DAY));
    const { token } = await startSession(loc.slug, { language: "en" });
    const saved = await saveFeedback(token, loc.slug, { rating: 5, tags: [], comment: "", kind: "private" });
    const sent: string[] = [];
    await notifyNewFeedback(saved.responseId, { send: async (m) => void sent.push(m.to) });
    expect(sent).toHaveLength(0);
  });
});

describe("manual payments", () => {
  it("only platform admins record payments; extends from the later of now and period end", async () => {
    const { owner, admin, b } = await setup();
    await expect(recordPayment(owner, b.id, { plan: "growth", months: 1, amountInr: 999, note: "" })).rejects.toSatisfy(code("FORBIDDEN"));
    const trialEnd = (await getEntitlements(b.id)).periodEnd;
    const r = await recordPayment(admin, b.id, { plan: "growth", months: 2, amountInr: 1998, note: "UPI ref 123" });
    expect(Math.round((r.periodEnd.getTime() - trialEnd.getTime()) / DAY)).toBeGreaterThanOrEqual(59);
    expect(await getEntitlements(b.id)).toMatchObject({ plan: "growth", state: "active", maxLocations: 1 });
    expect(await db.select().from(payments)).toMatchObject([{ plan: "growth", months: 2, amountInr: 1998, note: "UPI ref 123", recordedBy: admin }]);
    expect((await db.select().from(adminAudit)).map((a) => a.action)).toContain("payment_recorded");

    await setPlan(b.id, "growth", "active", new Date(Date.now() - 40 * DAY));
    const late = await recordPayment(admin, b.id, { plan: "starter", months: 1, amountInr: 499, note: "" });
    expect(Math.round((late.periodEnd.getTime() - Date.now()) / DAY)).toBe(30);
  });

  it("validates months and amount", async () => {
    const { admin, b } = await setup();
    await expect(recordPayment(admin, b.id, { plan: "growth", months: 0, amountInr: 999, note: "" })).rejects.toSatisfy(code("INVALID"));
    await expect(recordPayment(admin, b.id, { plan: "growth", months: 13, amountInr: 999, note: "" })).rejects.toSatisfy(code("INVALID"));
    await expect(recordPayment(admin, b.id, { plan: "growth", months: 1, amountInr: -1, note: "" })).rejects.toSatisfy(code("INVALID"));
  });

  it("shows plan details to members, amounts to owners only", async () => {
    const { owner, admin, b } = await setup();
    await recordPayment(admin, b.id, { plan: "growth", months: 1, amountInr: 999, note: "" });
    const staff = await makeUser();
    await addMember(staff, b.id, "staff");
    expect((await getPlanForUser(owner, b.id)).payments).toHaveLength(1);
    const s = await getPlanForUser(staff, b.id);
    expect(s.entitlements.plan).toBe("growth");
    expect(s.payments).toEqual([]);
    await expect(getPlanForUser(await makeUser(), b.id)).rejects.toSatisfy(code("NOT_FOUND"));
  });
});
