import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { qrScans } from "@/db/schema";
import { generateQrCode, normalizeQrCode, qrUrl, QR_ALPHABET } from "@/lib/qr-code";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { allocateQrBatch, assignQr, createQrBatch, listQrCodes, resolveQr, setQrStatus } from "@/server/qr";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

async function expectCode(p: Promise<unknown>, code: AppError["code"]) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

async function setup() {
  const admin = await makeUser({ admin: true });
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const { batchId, codes } = await createQrBatch(admin, { name: "Batch 1", quantity: 3 });
  await allocateQrBatch(admin, batchId, b.id);
  return { admin, owner, b, loc, codes, batchId };
}

describe("qr code helpers", () => {
  it("generates 8-character codes from the unambiguous alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const c = generateQrCode();
      expect(c).toHaveLength(8);
      for (const ch of c) expect(QR_ALPHABET).toContain(ch);
    }
    expect(QR_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it("normalizes lowercase and whitespace, rejects bad input", () => {
    expect(normalizeQrCode("  abcd2345 ")).toBe("ABCD2345");
    expect(normalizeQrCode("ABCD0345")).toBeNull();
    expect(normalizeQrCode("short")).toBeNull();
  });

  it("builds the short URL", () => {
    expect(qrUrl("ABCD2345")).toBe("http://localhost:3000/q/ABCD2345");
  });
});

describe("qr services", () => {
  it("creates a batch of unique unassigned codes", async () => {
    const admin = await makeUser({ admin: true });
    const { codes } = await createQrBatch(admin, { name: "B", quantity: 50 });
    expect(new Set(codes).size).toBe(50);
    expect((await resolveQr(codes[0])).kind).toBe("inactive");
  });

  it("only platform admins can create batches", async () => {
    const u = await makeUser();
    await expectCode(createQrBatch(u, { name: "B", quantity: 1 }), "FORBIDDEN");
  });

  it("rejects batch sizes outside 1 to 1000", async () => {
    const admin = await makeUser({ admin: true });
    await expectCode(createQrBatch(admin, { name: "B", quantity: 0 }), "INVALID");
    await expectCode(createQrBatch(admin, { name: "B", quantity: 1001 }), "INVALID");
  });

  it("reports unassigned codes as inactive", async () => {
    const { codes } = await setup();
    expect(await resolveQr(codes[0])).toEqual({ kind: "inactive", reason: "unassigned" });
  });

  it("assigns a code to a location and redirects to its landing page", async () => {
    const { owner, loc, codes } = await setup();
    const q = await assignQr(owner, codes[0], { locationId: loc.id });
    expect(q.status).toBe("active");
    expect(await resolveQr(codes[0])).toEqual({ kind: "redirect", to: `/l/${loc.slug}?qr=${codes[0]}` });
  });

  it("resolves a lowercase code", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    expect((await resolveQr(codes[0].toLowerCase())).kind).toBe("redirect");
  });

  it("assigns a code to an external https link", async () => {
    const { owner, b, codes } = await setup();
    await assignQr(owner, codes[1], { businessId: b.id, targetUrl: "https://example.com/menu" });
    expect(await resolveQr(codes[1])).toEqual({ kind: "redirect", to: "https://example.com/menu" });
  });

  it("rejects non-https external links", async () => {
    const { owner, b, codes } = await setup();
    await expectCode(assignQr(owner, codes[1], { businessId: b.id, targetUrl: "javascript:alert(1)" }), "INVALID");
  });

  it("re-points an active code within the same business", async () => {
    const { owner, b, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    const loc2 = await createLocation(owner, b.id, { name: "Second", googleReviewUrl: "https://g.page/r/b/review" });
    await assignQr(owner, codes[0], { locationId: loc2.id });
    expect(await resolveQr(codes[0])).toEqual({ kind: "redirect", to: `/l/${loc2.slug}?qr=${codes[0]}` });
  });

  it("refuses a code already used by another business", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    const other = await makeUser();
    const b2 = await createBusinessWithOwner(other, { name: "Other", category: "salon" });
    const l2 = await createLocation(other, b2.id, { name: "X", googleReviewUrl: "https://g.page/r/c/review" });
    await expectCode(assignQr(other, codes[0], { locationId: l2.id }), "QR_ALREADY_ASSIGNED");
  });

  it("refuses to attach a code to another tenant's location", async () => {
    const { loc, codes } = await setup();
    const other = await makeUser();
    await expectCode(assignQr(other, codes[0], { locationId: loc.id }), "NOT_FOUND");
  });

  it("refuses retired codes and unknown codes", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    await setQrStatus(owner, codes[0], "retired");
    await expectCode(assignQr(owner, codes[0], { locationId: loc.id }), "QR_NOT_ASSIGNABLE");
    await expectCode(assignQr(owner, "ZZZZZZZZ", { locationId: loc.id }), "NOT_FOUND");
  });

  it("shows paused and retired codes as inactive", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    await setQrStatus(owner, codes[0], "paused");
    expect(await resolveQr(codes[0])).toEqual({ kind: "inactive", reason: "paused" });
    await setQrStatus(owner, codes[0], "active");
    expect((await resolveQr(codes[0])).kind).toBe("redirect");
    await setQrStatus(owner, codes[0], "retired");
    expect(await resolveQr(codes[0])).toEqual({ kind: "inactive", reason: "retired" });
  });

  it("treats a code pointing at an inactive location as paused", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    const { updateLocation } = await import("@/server/businesses");
    await updateLocation(owner, loc.id, { isActive: false });
    expect(await resolveQr(codes[0])).toEqual({ kind: "inactive", reason: "paused" });
  });

  it("reports garbage and unknown codes as unknown", async () => {
    expect(await resolveQr("ZZZZZZZZ")).toEqual({ kind: "inactive", reason: "unknown" });
    expect(await resolveQr("../../etc")).toEqual({ kind: "inactive", reason: "unknown" });
  });

  it("only lets members change status", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    const other = await makeUser();
    await expectCode(setQrStatus(other, codes[0], "paused"), "NOT_FOUND");
  });

  it("logs one scan per resolve of a known code", async () => {
    const { owner, loc, codes } = await setup();
    const q = await assignQr(owner, codes[0], { locationId: loc.id });
    await resolveQr(codes[0], "Mozilla/5.0");
    await resolveQr(codes[0]);
    await resolveQr("ZZZZZZZZ");
    const rows = await db.select().from(qrScans).where(eq(qrScans.qrCodeId, q.id));
    expect(rows).toHaveLength(2);
    expect(rows[0].businessId).toBe(loc.businessId);
  });

  it("lists a business's codes with scan counts", async () => {
    const { owner, b, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    await resolveQr(codes[0]);
    const list = await listQrCodes(owner, b.id);
    expect(list.find((q) => q.code === codes[0])?.scanCount).toBe(1);
  });
});

describe("resolveQr resilience", () => {
  it("still redirects when the scan log write fails", async () => {
    const { owner, loc, codes } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    const { vi } = await import("vitest");
    const spy = vi.spyOn(db, "insert").mockImplementationOnce(() => {
      throw new Error("db hiccup");
    });
    const silence = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await resolveQr(codes[0])).kind).toBe("redirect");
    spy.mockRestore();
    silence.mockRestore();
  });
});

describe("batch allocation", () => {
  it("refuses to claim a code from a batch that was never allocated", async () => {
    const admin = await makeUser({ admin: true });
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
    const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
    const { codes } = await createQrBatch(admin, { name: "Loose", quantity: 1 });
    await expectCode(assignQr(owner, codes[0], { locationId: loc.id }), "QR_NOT_ASSIGNABLE");
  });

  it("refuses to claim a code allocated to another business", async () => {
    const { codes } = await setup();
    const other = await makeUser();
    const b2 = await createBusinessWithOwner(other, { name: "Other", category: "salon" });
    const l2 = await createLocation(other, b2.id, { name: "X", googleReviewUrl: "https://g.page/r/c/review" });
    await expectCode(assignQr(other, codes[1], { locationId: l2.id }), "QR_ALREADY_ASSIGNED");
  });

  it("only platform admins can allocate", async () => {
    const { owner, b, batchId } = await setup();
    await expectCode(allocateQrBatch(owner, batchId, b.id), "FORBIDDEN");
  });

  it("does not move codes already claimed by another business", async () => {
    const { admin, owner, loc, codes, batchId } = await setup();
    await assignQr(owner, codes[0], { locationId: loc.id });
    const other = await makeUser();
    const b2 = await createBusinessWithOwner(other, { name: "Other", category: "salon" });
    const moved = await allocateQrBatch(admin, batchId, b2.id);
    expect(moved).toBe(2);
    expect((await resolveQr(codes[0])).kind).toBe("redirect");
  });

  it("lists allocated but unclaimed codes for the business", async () => {
    const { owner, b } = await setup();
    const list = await listQrCodes(owner, b.id);
    expect(list).toHaveLength(3);
    expect(list.every((q) => q.status === "unassigned")).toBe(true);
  });
});
