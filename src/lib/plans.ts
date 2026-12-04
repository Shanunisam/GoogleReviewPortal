import type { PlanCode } from "@/db/schema";

export type Plan = { name: string; priceInr: number; maxLocations: number; aiDrafts: boolean; emailAlerts: boolean };

/** PRD §17 pricing hypothesis. */
export const PLANS: Record<PlanCode, Plan> = {
  starter: { name: "Starter", priceInr: 499, maxLocations: 1, aiDrafts: false, emailAlerts: false },
  growth: { name: "Growth", priceInr: 999, maxLocations: 1, aiDrafts: true, emailAlerts: true },
  pro: { name: "Pro", priceInr: 1999, maxLocations: 10, aiDrafts: true, emailAlerts: true },
};

export const TRIAL_PLAN: PlanCode = "pro";
export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
