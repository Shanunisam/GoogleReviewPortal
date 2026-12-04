import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import {
  adminAudit,
  businesses,
  user,
  type PlanCode,
} from "@/db/schema";
import { audit, requirePlatformAdmin } from "./audit";
import { getEntitlements, listPayments, type PaymentRow, type PlanState } from "./billing";
import { invalid, notFound } from "./errors";

const uuid = z.string().uuid();

export async function listBusinessOptions(adminUserId: string): Promise<{ id: string; name: string }[]> {
  await requirePlatformAdmin(adminUserId);
  return db.select({ id: businesses.id, name: businesses.name }).from(businesses).orderBy(asc(businesses.name));
}

export type TenantRow = {
  id: string;
  name: string;
  ownerEmail: string | null;
  plan: PlanCode;
  state: PlanState;
  periodEnd: Date;
  locations: number;
  feedback30d: number;
  drafts30d: number;
  scans30d: number;
  suspended: boolean;
  createdAt: Date;
};

async function tenantRows(where?: ReturnType<typeof eq>): Promise<TenantRow[]> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const n = (q: ReturnType<typeof sql>) => q.mapWith(Number);
  const rows = await db
    .select({
      id: businesses.id,
      name: businesses.name,
      createdAt: businesses.createdAt,
      suspendedAt: businesses.suspendedAt,
      ownerEmail: sql<string | null>`(select u.email from memberships m join "user" u on u.id = m.user_id
        where m.business_id = businesses.id and m.role = 'owner' order by m.created_at limit 1)`,
      locations: n(sql`(select count(*) from locations l where l.business_id = businesses.id)`),
      feedback30d: n(sql`(select count(*) from feedback_responses f where f.business_id = businesses.id and f.created_at >= ${since}::timestamptz)`),
      drafts30d: n(sql`(select count(*) from review_drafts d where d.business_id = businesses.id and d.created_at >= ${since}::timestamptz)`),
      scans30d: n(sql`(select count(*) from qr_scans s where s.business_id = businesses.id and s.scanned_at >= ${since}::timestamptz)`),
    })
    .from(businesses)
    .where(where)
    .orderBy(desc(businesses.createdAt));
  return Promise.all(
    rows.map(async ({ suspendedAt, ...r }) => {
      const e = await getEntitlements(r.id);
      return { ...r, plan: e.plan, state: e.state, periodEnd: e.periodEnd, suspended: !!suspendedAt };
    }),
  );
}

export async function listTenants(adminUserId: string): Promise<TenantRow[]> {
  await requirePlatformAdmin(adminUserId);
  return tenantRows();
}

export async function getTenantDetail(
  adminUserId: string,
  businessId: string,
): Promise<{
  tenant: TenantRow;
  payments: PaymentRow[];
  audit: { id: string; action: string; adminEmail: string; metadata: unknown; createdAt: Date }[];
}> {
  await requirePlatformAdmin(adminUserId);
  if (!uuid.safeParse(businessId).success) throw notFound("Business not found");
  const [tenant] = await tenantRows(eq(businesses.id, businessId));
  if (!tenant) throw notFound("Business not found");
  const [pays, log] = await Promise.all([
    listPayments(businessId),
    db
      .select({
        id: adminAudit.id,
        action: adminAudit.action,
        adminEmail: user.email,
        metadata: adminAudit.metadata,
        createdAt: adminAudit.createdAt,
      })
      .from(adminAudit)
      .innerJoin(user, eq(user.id, adminAudit.adminUserId))
      .where(eq(adminAudit.businessId, businessId))
      .orderBy(desc(adminAudit.createdAt))
      .limit(50),
  ]);
  return { tenant, payments: pays, audit: log };
}

export async function setSuspended(adminUserId: string, businessId: string, suspended: boolean, reason: string): Promise<void> {
  await requirePlatformAdmin(adminUserId);
  const why = reason.trim().slice(0, 500);
  if (!why) throw invalid("Give a reason; it goes in the audit log.");
  if (!uuid.safeParse(businessId).success) throw notFound("Business not found");
  const updated = await db
    .update(businesses)
    .set({ suspendedAt: suspended ? new Date() : null })
    .where(and(eq(businesses.id, businessId)))
    .returning({ id: businesses.id });
  if (!updated.length) throw notFound("Business not found");
  await audit(adminUserId, suspended ? "business_suspended" : "business_unsuspended", businessId, { reason: why });
}

