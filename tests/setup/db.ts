import { sql } from "drizzle-orm";
import { db } from "@/db/client";

const TABLES = [
  "qr_scans",
  "qr_codes",
  "qr_batches",
  "locations",
  "memberships",
  "businesses",
  "session",
  "account",
  "verification",
  '"user"',
];

export async function resetDb(): Promise<void> {
  await db.execute(sql.raw(`TRUNCATE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`));
}
