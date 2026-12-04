import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { adminAudit, user } from "@/db/schema";
import { forbidden } from "./errors";

export async function requirePlatformAdmin(userId: string): Promise<void> {
  const [u] = await db.select({ admin: user.isPlatformAdmin }).from(user).where(eq(user.id, userId)).limit(1);
  if (!u?.admin) throw forbidden();
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const [u] = await db.select({ admin: user.isPlatformAdmin }).from(user).where(eq(user.id, userId)).limit(1);
  return !!u?.admin;
}

export async function audit(
  adminUserId: string,
  action: string,
  businessId: string | null,
  metadata?: Record<string, string | number | boolean | null>,
): Promise<void> {
  await db.insert(adminAudit).values({ adminUserId, action, businessId, metadata: metadata ?? null });
}
