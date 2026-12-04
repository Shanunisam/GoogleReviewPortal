import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { adminAudit } from "@/db/schema";
import { getPublicLocation } from "@/lib/public-location";
import { getTenantDetail, listTenants, setSuspended } from "@/server/admin";
import { recordPayment } from "@/server/billing";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { saveFeedback, startSession } from "@/server/feedback";
import { allocateQrBatch, assignQr, createQrBatch, resolveQr } from "@/server/qr";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const code = (c: AppError["code"]) => (e: unknown) => e instanceof AppError && e.code === c;

async function setup() {
  const admin = await makeUser({ admin: true });
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const { batchId, codes } = await createQrBatch(admin, { name: "B", quantity: 1 });
  await allocateQrBatch(admin, batchId, b.id);
  await assignQr(owner, codes[0], { locationId: loc.id });
  return { admin, owner, b, loc, qr: codes[0] };
}

describe("platform admin", () => {
  it("lists tenants with owner, plan state and 30-day usage", async () => {
    const { admin, b, loc, qr } = await setup();
    await resolveQr(qr);
    const { token } = await startSession(loc.slug, { language: "en" });
    await saveFeedback(token, loc.slug, { rating: 4, tags: [], comment: "", kind: "private" });
    const rows = await listTenants(admin);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: b.id,
      name: "Cafe",
      ownerEmail: expect.stringContaining("@example.com"),
      plan: "pro",
      state: "trial",
      locations: 1,
      feedback30d: 1,
      drafts30d: 0,
      scans30d: 1,
      suspended: false,
    });
  });

  it("suspends and restores a tenant's public page and QR codes, with audit", async () => {
    const { admin, b, loc, qr } = await setup();
    await expect(setSuspended(admin, b.id, true, "")).rejects.toSatisfy(code("INVALID"));
    await setSuspended(admin, b.id, true, "Chargeback");
    expect(await getPublicLocation(loc.slug)).toBeNull();
    expect(await resolveQr(qr)).toEqual({ kind: "inactive", reason: "paused" });
    expect((await listTenants(admin))[0].suspended).toBe(true);
    await setSuspended(admin, b.id, false, "Resolved");
    expect(await getPublicLocation(loc.slug)).not.toBeNull();
    expect((await resolveQr(qr)).kind).toBe("redirect");
    const actions = (await db.select().from(adminAudit)).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["business_suspended", "business_unsuspended"]));
  });

  it("shows tenant detail with payments and recent audit", async () => {
    const { admin, b } = await setup();
    await recordPayment(admin, b.id, { plan: "growth", months: 1, amountInr: 999, note: "UPI" });
    const d = await getTenantDetail(admin, b.id);
    expect(d.tenant.name).toBe("Cafe");
    expect(d.payments).toHaveLength(1);
    expect(d.audit.map((a) => a.action)).toContain("payment_recorded");
    await expect(getTenantDetail(admin, "00000000-0000-0000-0000-000000000000")).rejects.toSatisfy(code("NOT_FOUND"));
  });

  it("refuses non-admins", async () => {
    const { owner, b } = await setup();
    await expect(listTenants(owner)).rejects.toSatisfy(code("FORBIDDEN"));
    await expect(setSuspended(owner, b.id, true, "x")).rejects.toSatisfy(code("FORBIDDEN"));
    await expect(getTenantDetail(owner, b.id)).rejects.toSatisfy(code("FORBIDDEN"));
  });
});
