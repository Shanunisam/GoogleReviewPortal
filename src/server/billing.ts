import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { businesses, locations, payments, planEnum, subscriptions, type PlanCode } from "@/db/schema";
import { GRACE_DAYS, PLANS, TRIAL_DAYS, TRIAL_PLAN } from "@/lib/plans";
import { audit, requirePlatformAdmin } from "./audit";
import { requireMembership } from "./businesses";
import { invalid, notFound } from "./errors";

const DAY = 86_400_000;

export type PlanState = "trial" | "active" | "grace" | "lapsed" | "suspended";

export type Entitlements = {
  plan: PlanCode;
  state: PlanState;
  maxLocations: number;
  aiDrafts: boolean;
  emailAlerts: boolean;
  periodEnd: Date;
  /** Whole days until period end (negative once past). */
  daysLeft: number;
};

export function trialEnd(from = new Date()): Date {
  return new Date(from.getTime() + TRIAL_DAYS * DAY);
}

/** The one place that decides what a business may use right now. */
export async function getEntitlements(businessId: string, now = new Date()): Promise<Entitlements> {
  const [row] = await db
    .select({ sub: subscriptions, suspendedAt: businesses.suspendedAt, createdAt: businesses.createdAt })
    .from(businesses)
    .leftJoin(subscriptions, eq(subscriptions.businessId, businesses.id))
    .where(eq(businesses.id, businessId))
    .limit(1);
  if (!row) throw notFound("Business not found");

  const plan = row.sub?.plan ?? TRIAL_PLAN;
  const periodEnd = row.sub?.periodEnd ?? trialEnd(row.createdAt);
  const base = PLANS[plan];
  let state: PlanState;
  if (row.suspendedAt) state = "suspended";
  else if (row.sub?.status === "cancelled" && now > periodEnd) state = "lapsed";
  else if (now <= periodEnd) state = (row.sub?.status ?? "trial") === "trial" ? "trial" : "active";
  else if (now.getTime() <= periodEnd.getTime() + GRACE_DAYS * DAY) state = "grace";
  else state = "lapsed";

  const paidFeatures = state !== "lapsed" && state !== "suspended";
  return {
    plan,
    state,
    maxLocations: base.maxLocations,
    aiDrafts: paidFeatures && base.aiDrafts,
    emailAlerts: paidFeatures && base.emailAlerts,
    periodEnd,
    daysLeft: Math.ceil((periodEnd.getTime() - now.getTime()) / DAY),
  };
}

const paymentInput = z.object({
  plan: z.enum(planEnum.enumValues),
  months: z.number().int().min(1, "Months must be 1 to 12").max(12, "Months must be 1 to 12"),
  amountInr: z.number().int().min(0, "Amount can't be negative").max(1_000_000),
  note: z.string().max(500).default(""),
});

export async function recordPayment(
  adminUserId: string,
  businessId: string,
  input: z.input<typeof paymentInput>,
): Promise<{ periodEnd: Date }> {
  await requirePlatformAdmin(adminUserId);
  const parsed = paymentInput.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0].message);
  const v = parsed.data;
  const current = await getEntitlements(businessId);
  const from = Math.max(Date.now(), current.periodEnd.getTime());
  const periodEnd = new Date(from + v.months * 30 * DAY);

  await db.transaction(async (tx) => {
    await tx
      .insert(subscriptions)
      .values({ businessId, plan: v.plan, status: "active", periodEnd })
      .onConflictDoUpdate({ target: subscriptions.businessId, set: { plan: v.plan, status: "active", periodEnd } });
    await tx.insert(payments).values({
      businessId,
      plan: v.plan,
      months: v.months,
      amountInr: v.amountInr,
      note: v.note.trim(),
      recordedBy: adminUserId,
    });
  });
  await audit(adminUserId, "payment_recorded", businessId, {
    plan: v.plan,
    months: v.months,
    amountInr: v.amountInr,
    periodEnd: periodEnd.toISOString(),
  });
  return { periodEnd };
}

export type PaymentRow = { id: string; plan: PlanCode; months: number; amountInr: number; note: string; createdAt: Date };

export async function listPayments(businessId: string): Promise<PaymentRow[]> {
  return db
    .select({
      id: payments.id,
      plan: payments.plan,
      months: payments.months,
      amountInr: payments.amountInr,
      note: payments.note,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(eq(payments.businessId, businessId))
    .orderBy(desc(payments.createdAt));
}

export async function getPlanForUser(
  userId: string,
  businessId: string,
): Promise<{ entitlements: Entitlements; payments: PaymentRow[]; locationCount: number }> {
  const role = await requireMembership(userId, businessId);
  const [entitlements, pays, locCount] = await Promise.all([
    getEntitlements(businessId),
    role === "owner" ? listPayments(businessId) : Promise.resolve([]),
    db.$count(locations, eq(locations.businessId, businessId)),
  ]);
  return { entitlements, payments: pays, locationCount: locCount };
}
