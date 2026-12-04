import { asc } from "drizzle-orm";
import { db } from "@/db/client";
import { businesses } from "@/db/schema";
import { requirePlatformAdmin } from "./audit";

export async function listBusinessOptions(adminUserId: string): Promise<{ id: string; name: string }[]> {
  await requirePlatformAdmin(adminUserId);
  return db.select({ id: businesses.id, name: businesses.name }).from(businesses).orderBy(asc(businesses.name));
}
