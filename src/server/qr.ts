import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { businesses, locations, qrBatches, qrCodes, qrScans, type QrCode, type QrStatus } from "@/db/schema";
import { generateQrCode, normalizeQrCode, qrUrl } from "@/lib/qr-code";
import { audit, requirePlatformAdmin } from "./audit";
import { requireMembership, getLocationForUser } from "./businesses";
import { AppError, invalid, notFound } from "./errors";

const MANAGERS = ["owner", "manager"] as const;


export async function createQrBatch(
  adminUserId: string,
  input: { name: string; quantity: number },
): Promise<{ batchId: string; codes: string[] }> {
  await requirePlatformAdmin(adminUserId);
  const quantity = Math.floor(input.quantity);
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 1000) {
    throw invalid("Quantity must be between 1 and 1000.");
  }
  const name = input.name.trim().slice(0, 120) || `Batch ${new Date().toISOString().slice(0, 10)}`;

  return db.transaction(async (tx) => {
    const [batch] = await tx.insert(qrBatches).values({ name, quantity, createdBy: adminUserId }).returning();
    const codes = new Set<string>();
    // 31^8 ≈ 8.5e11 codes, so collisions are rare; retry the few that clash.
    for (let attempt = 0; codes.size < quantity && attempt < 10; attempt++) {
      const fresh: string[] = [];
      while (codes.size + fresh.length < quantity) {
        const c = generateQrCode();
        if (!codes.has(c) && !fresh.includes(c)) fresh.push(c);
      }
      const inserted = await tx
        .insert(qrCodes)
        .values(fresh.map((code) => ({ code, batchId: batch.id })))
        .onConflictDoNothing({ target: qrCodes.code })
        .returning({ code: qrCodes.code });
      inserted.forEach((r) => codes.add(r.code));
    }
    if (codes.size < quantity) throw new Error("Could not generate enough unique QR codes");
    return { batchId: batch.id, codes: [...codes] };
  }).then(async (r) => {
    await audit(adminUserId, "qr_batch_created", null, { batchId: r.batchId, quantity });
    return r;
  });
}

/**
 * Admin hands a printed batch to a business (when the stand is sold or shipped).
 * Only codes still unassigned move; codes another business already claimed stay put.
 * Returns how many codes were allocated.
 */
export async function allocateQrBatch(adminUserId: string, batchId: string, businessId: string): Promise<number> {
  await requirePlatformAdmin(adminUserId);
  const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  if (!isUuid(batchId)) throw notFound("Batch not found");
  if (!isUuid(businessId)) throw notFound("Business not found");
  const [b] = await db.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) throw notFound("Business not found");
  const moved = await db
    .update(qrCodes)
    .set({ businessId })
    .where(and(eq(qrCodes.batchId, batchId), eq(qrCodes.status, "unassigned")))
    .returning({ id: qrCodes.id });
  await audit(adminUserId, "qr_batch_allocated", businessId, { batchId, codes: moved.length });
  return moved.length;
}

export type BatchSummary = {
  id: string;
  name: string;
  quantity: number;
  createdAt: Date;
  allocatedTo: string | null;
  assigned: number;
};

export async function listBatches(adminUserId: string): Promise<BatchSummary[]> {
  await requirePlatformAdmin(adminUserId);
  const rows = await db
    .select({
      id: qrBatches.id,
      name: qrBatches.name,
      quantity: qrBatches.quantity,
      createdAt: qrBatches.createdAt,
      allocatedTo: sql<string | null>`(array_agg(distinct ${businesses.name}) filter (where ${businesses.name} is not null))[1]`,
      assigned: sql<number>`count(${qrCodes.id}) filter (where ${qrCodes.status} <> 'unassigned')`.mapWith(Number),
    })
    .from(qrBatches)
    .leftJoin(qrCodes, eq(qrCodes.batchId, qrBatches.id))
    .leftJoin(businesses, eq(businesses.id, qrCodes.businessId))
    .groupBy(qrBatches.id)
    .orderBy(desc(qrBatches.createdAt), desc(qrBatches.id));
  return rows;
}

export async function getBatchCodes(adminUserId: string, batchId: string): Promise<{ code: string; url: string }[]> {
  await requirePlatformAdmin(adminUserId);
  if (!/^[0-9a-f-]{36}$/i.test(batchId)) throw notFound("Batch not found");
  const rows = await db
    .select({ code: qrCodes.code })
    .from(qrCodes)
    .where(eq(qrCodes.batchId, batchId))
    .orderBy(asc(qrCodes.code));
  return rows.map((r) => ({ code: r.code, url: qrUrl(r.code) }));
}

/** Any member of the business that holds the code (for downloads); everyone else gets NOT_FOUND. */
export async function getQrForMember(userId: string, rawCode: string): Promise<QrCode> {
  return getOwnedQr(userId, rawCode);
}

type AssignTarget = { locationId: string } | { businessId: string; targetUrl: string };

function checkExternalUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw invalid("Enter a full link starting with https://");
  }
  if (u.protocol !== "https:") throw invalid("The link must start with https://");
  return u.toString();
}

export async function assignQr(userId: string, rawCode: string, target: AssignTarget): Promise<QrCode> {
  const code = normalizeQrCode(rawCode);
  if (!code) throw notFound("QR code not found");

  let businessId: string;
  let values: Partial<typeof qrCodes.$inferInsert>;
  if ("locationId" in target) {
    const loc = await getLocationForUser(userId, target.locationId, [...MANAGERS]);
    businessId = loc.businessId;
    values = { locationId: loc.id, targetUrl: null };
  } else {
    await requireMembership(userId, target.businessId, [...MANAGERS]);
    businessId = target.businessId;
    values = { locationId: null, targetUrl: checkExternalUrl(target.targetUrl) };
  }

  return db.transaction(async (tx) => {
    const [q] = await tx.select().from(qrCodes).where(eq(qrCodes.code, code)).for("update").limit(1);
    if (!q) throw notFound("QR code not found");
    if (q.status === "retired") throw new AppError("QR_NOT_ASSIGNABLE", "This QR code has been retired.");
    if (!q.businessId) {
      throw new AppError(
        "QR_NOT_ASSIGNABLE",
        "This QR code hasn't been allocated to your business yet. Please contact BrokenLogix support.",
      );
    }
    if (q.businessId !== businessId) {
      throw new AppError("QR_ALREADY_ASSIGNED", "This QR code is already in use by another business.");
    }
    const [updated] = await tx
      .update(qrCodes)
      .set({
        ...values,
        businessId,
        status: q.status === "paused" ? "paused" : "active",
        assignedAt: q.assignedAt ?? new Date(),
      })
      .where(eq(qrCodes.id, q.id))
      .returning();
    return updated;
  });
}

/** Loads a code owned by a business the caller manages. */
async function getOwnedQr(userId: string, rawCode: string, roles?: ("owner" | "manager" | "staff")[]) {
  const code = normalizeQrCode(rawCode);
  if (!code) throw notFound("QR code not found");
  const [q] = await db.select().from(qrCodes).where(eq(qrCodes.code, code)).limit(1);
  if (!q?.businessId) throw notFound("QR code not found");
  try {
    await requireMembership(userId, q.businessId, roles);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") throw notFound("QR code not found");
    throw e;
  }
  return q;
}

export async function setQrStatus(
  userId: string,
  rawCode: string,
  status: Exclude<QrStatus, "unassigned">,
): Promise<QrCode> {
  // Owners switch a code on or off, or retire it for good; only allocation can make it unassigned.
  if (status !== "active" && status !== "paused" && status !== "retired") throw invalid("Unknown status");
  const q = await getOwnedQr(userId, rawCode, [...MANAGERS]);
  if (q.status === "retired") {
    throw new AppError("QR_NOT_ASSIGNABLE", "This QR code has been retired.");
  }
  if (q.status === "unassigned" && status !== "retired") {
    throw new AppError("QR_NOT_ASSIGNABLE", "Set this QR code up before turning it on.");
  }
  const [updated] = await db.update(qrCodes).set({ status }).where(eq(qrCodes.id, q.id)).returning();
  return updated;
}

export type QrListItem = QrCode & { locationName: string | null; scanCount: number };

export async function listQrCodes(userId: string, businessId: string): Promise<QrListItem[]> {
  await requireMembership(userId, businessId);
  const rows = await db
    .select({ qr: qrCodes, locationName: locations.name })
    .from(qrCodes)
    .leftJoin(locations, eq(locations.id, qrCodes.locationId))
    .where(eq(qrCodes.businessId, businessId))
    .orderBy(sql`${qrCodes.assignedAt} desc nulls last`, asc(qrCodes.code));
  if (rows.length === 0) return [];
  const counts = await db
    .select({ id: qrScans.qrCodeId, n: count() })
    .from(qrScans)
    .where(inArray(qrScans.qrCodeId, rows.map((r) => r.qr.id)))
    .groupBy(qrScans.qrCodeId);
  const byId = new Map(counts.map((c) => [c.id, Number(c.n)]));
  return rows.map((r) => ({ ...r.qr, locationName: r.locationName, scanCount: byId.get(r.qr.id) ?? 0 }));
}

export type ResolveResult =
  | { kind: "redirect"; to: string }
  | { kind: "inactive"; reason: "unknown" | "unassigned" | "paused" | "retired" };

/** Public: decides where a scanned code goes and records the scan. */
export async function resolveQr(rawCode: string, userAgent?: string | null): Promise<ResolveResult> {
  const code = normalizeQrCode(rawCode);
  if (!code) return { kind: "inactive", reason: "unknown" };
  const [row] = await db
    .select({ qr: qrCodes, slug: locations.slug, locationActive: locations.isActive, suspendedAt: businesses.suspendedAt })
    .from(qrCodes)
    .leftJoin(locations, eq(locations.id, qrCodes.locationId))
    .leftJoin(businesses, eq(businesses.id, qrCodes.businessId))
    .where(eq(qrCodes.code, code))
    .limit(1);
  if (!row) return { kind: "inactive", reason: "unknown" };

  // Analytics must never block the customer's redirect.
  try {
    await db.insert(qrScans).values({
      qrCodeId: row.qr.id,
      businessId: row.qr.businessId,
      userAgent: userAgent ? userAgent.slice(0, 300) : null,
    });
  } catch (e) {
    console.error("qr scan log failed", e);
  }

  const { qr } = row;
  if (qr.status === "unassigned" || !qr.businessId) return { kind: "inactive", reason: "unassigned" };
  if (qr.status === "retired") return { kind: "inactive", reason: "retired" };
  if (qr.status === "paused" || row.suspendedAt) return { kind: "inactive", reason: "paused" };
  if (qr.locationId) {
    if (!row.slug || row.locationActive === false) return { kind: "inactive", reason: "paused" };
    return { kind: "redirect", to: `/l/${row.slug}?qr=${qr.code}` };
  }
  if (qr.targetUrl) return { kind: "redirect", to: qr.targetUrl };
  return { kind: "inactive", reason: "unassigned" };
}
