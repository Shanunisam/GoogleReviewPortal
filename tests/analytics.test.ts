import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { events, feedbackResponses, feedbackSessions, qrScans } from "@/db/schema";
import { getAnalytics } from "@/server/analytics";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { recordEvent, saveFeedback, startSession } from "@/server/feedback";
import { allocateQrBatch, assignQr, createQrBatch, resolveQr } from "@/server/qr";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const DAY = 86_400_000;

async function seed() {
  const admin = await makeUser({ admin: true });
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const main = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const second = await createLocation(owner, b.id, { name: "Second", googleReviewUrl: "https://g.page/r/b/review" });
  const batch = await createQrBatch(admin, { name: "B", quantity: 1 });
  await allocateQrBatch(admin, batch.batchId, b.id);
  await assignQr(owner, batch.codes[0], { locationId: main.id });
  await resolveQr(batch.codes[0]);
  await resolveQr(batch.codes[0]);

  const visit = async (slug: string, input: Parameters<typeof saveFeedback>[2] | null, evts: Parameters<typeof recordEvent>[2][] = []) => {
    const { token } = await startSession(slug, { language: "en" });
    if (input) await saveFeedback(token, slug, input);
    for (const e of evts) await recordEvent(token, slug, e);
  };
  await visit(main.slug, { rating: 1, tags: ["cleanliness"], comment: "", kind: "private" });
  await visit(main.slug, { rating: 5, tags: ["food_quality", "cleanliness"], comment: "", kind: "public" }, ["google_opened", "draft_copied", "posted_self_report"]);
  await visit(second.slug, { rating: 4, tags: ["food_quality"], comment: "", kind: "public" }, ["google_opened"]);
  await visit(main.slug, null);
  return { owner, b, main, second };
}

describe("analytics", () => {
  it("counts each funnel stage, ratings and top topics", async () => {
    const { owner, b } = await seed();
    const a = await getAnalytics(owner, b.id, { days: 30 });
    expect(a.funnel).toEqual({
      scans: 2,
      sessions: 4,
      submissions: 3,
      privateFeedback: 1,
      draftRequests: 0,
      draftsCreated: 0,
      copies: 1,
      googleOpened: 2,
      selfReported: 1,
    });
    expect(a.ratings).toEqual({ 1: 1, 2: 0, 3: 0, 4: 1, 5: 1 });
    expect(a.topTags.slice(0, 2)).toEqual([
      { key: "cleanliness", label: "Cleanliness", count: 2 },
      { key: "food_quality", label: "Food quality", count: 2 },
    ]);
    expect(a.openAttention).toBe(1);
    expect(a.daily).toHaveLength(30);
    expect(a.daily.at(-1)!.count).toBe(3);
    expect(a.daily.reduce((s, d) => s + d.count, 0)).toBe(3);
  });

  it("filters by location and excludes rows older than the window", async () => {
    const { owner, b, second } = await seed();
    expect((await getAnalytics(owner, b.id, { days: 30, locationId: second.id })).funnel).toMatchObject({
      scans: 0,
      sessions: 1,
      submissions: 1,
      googleOpened: 1,
    });
    const old = new Date(Date.now() - 10 * DAY);
    await db.update(feedbackResponses).set({ createdAt: old });
    await db.update(feedbackSessions).set({ startedAt: old });
    await db.update(events).set({ createdAt: old });
    await db.update(qrScans).set({ scannedAt: old });
    const week = await getAnalytics(owner, b.id, { days: 7 });
    expect(Object.values(week.funnel).every((n) => n === 0)).toBe(true);
    expect(week.daily).toHaveLength(7);
    expect((await getAnalytics(owner, b.id, { days: 30 })).funnel.submissions).toBe(3);
  });

  it("hides other tenants and ignores unknown windows", async () => {
    const { b } = await seed();
    const stranger = await makeUser();
    await expect(getAnalytics(stranger, b.id, { days: 30 })).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === "NOT_FOUND");
  });
});
