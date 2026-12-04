import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { events, feedbackResponses, feedbackSessions } from "@/db/schema";
import { getPublicLocation } from "@/lib/public-location";
import { createBusinessWithOwner, createLocation, updateLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { recordEvent, resolveSession, saveFeedback, startSession } from "@/server/feedback";
import { allocateQrBatch, assignQr, createQrBatch } from "@/server/qr";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

async function expectCode(p: Promise<unknown>, code: AppError["code"]) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

async function setup() {
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const loc2 = await createLocation(owner, b.id, { name: "Second", googleReviewUrl: "https://g.page/r/b/review" });
  return { owner, b, loc, loc2 };
}

const good = { rating: 4, tags: ["food_quality"], comment: "Nice dosa", kind: "private" as const };

describe("public location", () => {
  it("returns display data for an active location and null otherwise", async () => {
    const { owner, loc } = await setup();
    const pub = await getPublicLocation(loc.slug);
    expect(pub).toMatchObject({ businessName: "Cafe", locationName: "Main", category: "restaurant" });
    expect(pub).not.toHaveProperty("id");
    await updateLocation(owner, loc.id, { isActive: false });
    expect(await getPublicLocation(loc.slug)).toBeNull();
    expect(await getPublicLocation("nope")).toBeNull();
  });
});

describe("feedback sessions", () => {
  it("starts a session, stores only a hash, and saves private feedback", async () => {
    const { loc } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    expect(token.length).toBeGreaterThanOrEqual(40);
    const [s] = await db.select().from(feedbackSessions);
    expect(s.tokenHash).not.toContain(token);
    const { responseId } = await saveFeedback(token, loc.slug, good);
    const [r] = await db.select().from(feedbackResponses).where(eq(feedbackResponses.id, responseId));
    expect(r).toMatchObject({ rating: 4, tags: ["food_quality"], comment: "Nice dosa", kind: "private" });
    const [s2] = await db.select().from(feedbackSessions);
    expect(s2.completedAt).not.toBeNull();
  });

  it("updates the same row on a second save (double tap)", async () => {
    const { loc } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    const a = await saveFeedback(token, loc.slug, good);
    const b = await saveFeedback(token, loc.slug, { ...good, comment: "Edited" });
    expect(b.responseId).toBe(a.responseId);
    expect(await db.select().from(feedbackResponses)).toHaveLength(1);
  });

  it("rejects a token used on another location", async () => {
    const { loc, loc2 } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    await expectCode(saveFeedback(token, loc2.slug, good), "NOT_FOUND");
    expect(await db.select().from(feedbackResponses)).toHaveLength(0);
  });

  it("rejects garbage tokens", async () => {
    const { loc } = await setup();
    await expectCode(resolveSession("garbage", loc.slug), "NOT_FOUND");
  });

  it("rejects sessions older than 24 hours", async () => {
    const { loc } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    await db.update(feedbackSessions).set({ startedAt: new Date(Date.now() - 25 * 3600 * 1000) });
    await expectCode(resolveSession(token, loc.slug), "NOT_FOUND");
  });

  it("validates rating, tags and comment length", async () => {
    const { loc } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    await expectCode(saveFeedback(token, loc.slug, { ...good, rating: 0 }), "INVALID");
    await expectCode(saveFeedback(token, loc.slug, { ...good, rating: 6 }), "INVALID");
    await expectCode(saveFeedback(token, loc.slug, { ...good, tags: ["haircut"] }), "INVALID");
    await expectCode(saveFeedback(token, loc.slug, { ...good, comment: "x".repeat(1001) }), "INVALID");
  });

  it("stores contact details only with consent", async () => {
    const { loc } = await setup();
    const t1 = (await startSession(loc.slug, { language: "en" })).token;
    await saveFeedback(t1, loc.slug, { ...good, contact: { name: "Anu", contact: "9999", consent: false } });
    const t2 = (await startSession(loc.slug, { language: "en" })).token;
    await saveFeedback(t2, loc.slug, { ...good, contact: { name: "Anu", contact: "9999", consent: true } });
    const rows = await db.select().from(feedbackResponses).orderBy(feedbackResponses.createdAt);
    expect(rows[0]).toMatchObject({ customerName: null, customerContact: null, contactConsent: false });
    expect(rows[1]).toMatchObject({ customerName: "Anu", customerContact: "9999", contactConsent: true });
  });

  it("flags 1 and 2 star feedback as needing attention", async () => {
    const { loc } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    await saveFeedback(token, loc.slug, { ...good, rating: 2 });
    const [r] = await db.select().from(feedbackResponses);
    expect(r.needsAttention).toBe(true);
  });

  it("links the QR code only when it belongs to the same location", async () => {
    const { owner, b, loc, loc2 } = await setup();
    const admin = await makeUser({ admin: true });
    const { batchId, codes } = await createQrBatch(admin, { name: "B", quantity: 1 });
    await allocateQrBatch(admin, batchId, b.id);
    await assignQr(owner, codes[0], { locationId: loc.id });
    await startSession(loc.slug, { language: "en", qrCode: codes[0] });
    await startSession(loc2.slug, { language: "en", qrCode: codes[0] });
    const rows = await db.select().from(feedbackSessions).orderBy(feedbackSessions.startedAt);
    expect(rows[0].qrCodeId).not.toBeNull();
    expect(rows[1].qrCodeId).toBeNull();
  });

  it("records allowlisted events and the posted self-report", async () => {
    const { loc } = await setup();
    const { token } = await startSession(loc.slug, { language: "en" });
    await saveFeedback(token, loc.slug, { ...good, kind: "public" });
    await recordEvent(token, loc.slug, "google_opened");
    await recordEvent(token, loc.slug, "posted_self_report");
    await expectCode(recordEvent(token, loc.slug, "drop_table" as never), "INVALID");
    const types = (await db.select().from(events)).map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(["session_started", "google_opened", "posted_self_report"]));
    const [r] = await db.select().from(feedbackResponses);
    expect(r.postedSelfReport).toBe(true);
  });
});
