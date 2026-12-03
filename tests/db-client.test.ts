import { afterEach, describe, expect, it, vi } from "vitest";

const saved = process.env.DATABASE_URL;
afterEach(() => {
  process.env.DATABASE_URL = saved;
  vi.resetModules();
});

describe("db client", () => {
  it("can be imported without DATABASE_URL (next build has no runtime env)", async () => {
    delete process.env.DATABASE_URL;
    const g = globalThis as { __pgClient?: unknown };
    const prev = g.__pgClient;
    g.__pgClient = undefined;
    vi.resetModules();
    await expect(import("@/db/client")).resolves.toBeDefined();
    g.__pgClient = prev;
  });
});
