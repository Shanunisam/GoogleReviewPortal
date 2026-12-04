import { sql } from "drizzle-orm";
import { db } from "@/db/client";

const TABLES = [
  "admin_audit",
  "payments",
  "subscriptions",
  "notifications",
  "feedback_notes",
  "events",
  "review_drafts",
  "feedback_responses",
  "feedback_sessions",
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
