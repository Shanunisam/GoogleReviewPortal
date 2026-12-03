import { describe, expect, it } from "vitest";
import { parseEnv } from "@/env";

const base = {
  DATABASE_URL: "postgres://u:p@localhost/db",
  BETTER_AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("throws when DATABASE_URL is missing", () => {
    expect(() => parseEnv({ BETTER_AUTH_SECRET: "x".repeat(32) })).toThrow(/DATABASE_URL/);
  });

  it("strips a trailing slash from APP_URL", () => {
    expect(parseEnv({ ...base, APP_URL: "https://example.com/" }).APP_URL).toBe("https://example.com");
  });

  it("defaults APP_URL to localhost", () => {
    expect(parseEnv(base).APP_URL).toBe("http://localhost:3000");
  });
});

describe("parseEnv in production", () => {
  it("requires APP_URL", () => {
    expect(() => parseEnv({ ...base, NODE_ENV: "production" })).toThrow(/APP_URL/);
  });

  it("refuses a localhost APP_URL", () => {
    expect(() => parseEnv({ ...base, NODE_ENV: "production", APP_URL: "http://localhost:3000" })).toThrow(/APP_URL/);
  });

  it("accepts a real https APP_URL", () => {
    expect(parseEnv({ ...base, NODE_ENV: "production", APP_URL: "https://reviews.example.com" }).APP_URL).toBe(
      "https://reviews.example.com",
    );
  });
});
