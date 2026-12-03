import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db/client";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  appName: "BrokenLogix Review Assistant",
  // Read at module load but never throws; env() validation runs at request time via qrUrl etc.
  baseURL: process.env.APP_URL,
  trustedOrigins: [process.env.APP_URL, process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`].filter(
    (o): o is string => !!o,
  ),
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      // Never settable from sign-up input; only changed directly in the database.
      isPlatformAdmin: { type: "boolean", defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: { enabled: process.env.NODE_ENV === "production" },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
