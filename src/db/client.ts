import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  var __pgClient: ReturnType<typeof postgres> | undefined;
}

function makeClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  // prepare:false keeps us compatible with Neon's pooled (pgbouncer) endpoint.
  return postgres(url, { max: 10, prepare: false, onnotice: () => {} });
}

const client = globalThis.__pgClient ?? makeClient();
if (process.env.NODE_ENV !== "production") globalThis.__pgClient = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
