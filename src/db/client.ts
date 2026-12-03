import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  var __pgClient: ReturnType<typeof postgres> | undefined;
}

// postgres.js connects on the first query, not here, so a missing URL only fails at runtime
// (keeps `next build` working without env). prepare:false suits Neon's pooled endpoint.
const client =
  globalThis.__pgClient ??
  postgres(process.env.DATABASE_URL ?? "postgres://missing-database-url/invalid", {
    max: 3,
    idle_timeout: 20,
    prepare: false,
    onnotice: () => {},
  });
if (process.env.NODE_ENV !== "production") globalThis.__pgClient = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
