import { db } from "@/db/client";
import { memberships, user } from "@/db/schema";
import type { Role } from "@/db/schema";

let n = 0;
export async function makeUser(opts: { admin?: boolean } = {}) {
  n += 1;
  const id = `user-${n}-${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(user).values({ id, name: `User ${n}`, email: `${id}@example.com`, isPlatformAdmin: !!opts.admin });
  return id;
}

export async function addMember(userId: string, businessId: string, role: Role) {
  await db.insert(memberships).values({ userId, businessId, role });
}
