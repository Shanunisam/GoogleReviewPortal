import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";

const origin = "https://app.example.com";

describe("safeNextPath", () => {
  it("keeps a same-origin path with its query", () => {
    expect(safeNextPath("/dashboard/abc?x=1", origin)).toBe("/dashboard/abc?x=1");
  });

  it.each(["//evil.com", "/\\evil.com", "/\t/evil.com", "/%09/evil.com", "https://evil.com", "javascript:alert(1)"])(
    "falls back for %j",
    (next) => {
      expect(safeNextPath(next, origin)).toBe("/dashboard");
    },
  );

  it("falls back when missing", () => {
    expect(safeNextPath(null, origin)).toBe("/dashboard");
  });
});
