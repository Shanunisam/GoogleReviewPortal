import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.string().optional(),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
    APP_URL: z.string().url().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV !== "production") return;
    // Printed QR codes carry APP_URL forever, so production must never fall back to localhost.
    if (!v.APP_URL) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "APP_URL is required in production" });
    } else if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(v.APP_URL)) {
      ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "APP_URL must not be localhost in production" });
    }
  })
  .transform((v) => ({
    DATABASE_URL: v.DATABASE_URL,
    BETTER_AUTH_SECRET: v.BETTER_AUTH_SECRET,
    APP_URL: (v.APP_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  }));

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const fields = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${fields}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Parsed on first use at runtime, so `next build` can import modules without a live env. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
