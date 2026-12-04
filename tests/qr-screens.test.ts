import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { adminAudit } from "@/db/schema";
import { qrPng, qrSvg } from "@/lib/qr-image";
import { qrUrl } from "@/lib/qr-code";
import { createBusinessWithOwner } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { allocateQrBatch, createQrBatch, getBatchCodes, getQrForMember, listBatches } from "@/server/qr";
import { addMember, makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const code = (c: AppError["code"]) => (e: unknown) => e instanceof AppError && e.code === c;

describe("qr screens", () => {
  it("lists batches with allocation and assignment counts, admins only", async () => {
    const admin = await makeUser({ admin: true });
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
    const one = await createQrBatch(admin, { name: "Stands Dec", quantity: 4 });
    await createQrBatch(admin, { name: "Spare", quantity: 2 });
    await allocateQrBatch(admin, one.batchId, b.id);
    const list = await listBatches(admin);
    expect(list.map((x) => x.name)).toEqual(["Spare", "Stands Dec"]);
    expect(list[1]).toMatchObject({ quantity: 4, allocatedTo: "Cafe", assigned: 0 });
    expect(list[0].allocatedTo).toBeNull();
    const codes = await getBatchCodes(admin, one.batchId);
    expect(codes).toHaveLength(4);
    expect(codes[0].url).toBe(qrUrl(codes[0].code));
    await expect(listBatches(owner)).rejects.toSatisfy(code("FORBIDDEN"));
    await expect(getBatchCodes(owner, one.batchId)).rejects.toSatisfy(code("FORBIDDEN"));
  });

  it("writes an audit row for batch creation and allocation", async () => {
    const admin = await makeUser({ admin: true });
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
    const { batchId } = await createQrBatch(admin, { name: "A", quantity: 1 });
    await allocateQrBatch(admin, batchId, b.id);
    const rows = await db.select().from(adminAudit).orderBy(adminAudit.createdAt);
    expect(rows.map((r) => r.action)).toEqual(["qr_batch_created", "qr_batch_allocated"]);
    expect(rows[1]).toMatchObject({ adminUserId: admin, businessId: b.id });
  });

  it("renders QR images and only lets members of the owning business download", async () => {
    const svg = await qrSvg("https://example.in/q/ABCDEFGH");
    expect(svg).toContain("<svg");
    const png = await qrPng("https://example.in/q/ABCDEFGH");
    expect(png.subarray(1, 4).toString()).toBe("PNG");

    const admin = await makeUser({ admin: true });
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
    const { batchId, codes } = await createQrBatch(admin, { name: "A", quantity: 1 });
    await allocateQrBatch(admin, batchId, b.id);
    const staff = await makeUser();
    await addMember(staff, b.id, "staff");
    expect((await getQrForMember(staff, codes[0])).code).toBe(codes[0]);
    await expect(getQrForMember(await makeUser(), codes[0])).rejects.toSatisfy(code("NOT_FOUND"));
  });
});
