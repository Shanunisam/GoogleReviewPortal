import { describe, expect, it } from "vitest";
import { validateGoogleReviewUrl } from "@/lib/google-review-url";

describe("validateGoogleReviewUrl", () => {
  it.each([
    "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4",
    "https://g.page/r/CbX1yZ2abc/review",
    "https://www.google.com/maps/place/Cafe/@9.9,76.2,17z",
    "https://maps.google.com/?cid=123456",
    "https://maps.app.goo.gl/AbCdEf123",
    "https://g.co/kgs/AbCdEf",
  ])("accepts %s", (url) => {
    expect(validateGoogleReviewUrl(url)).toEqual({ ok: true, url });
  });

  it("trims surrounding whitespace", () => {
    expect(validateGoogleReviewUrl("  https://g.page/r/abc/review  ")).toEqual({
      ok: true,
      url: "https://g.page/r/abc/review",
    });
  });

  it("rejects http links", () => {
    expect(validateGoogleReviewUrl("http://g.page/r/abc/review").ok).toBe(false);
  });

  it("rejects lookalike hosts", () => {
    expect(validateGoogleReviewUrl("https://google.com.evil.io/x").ok).toBe(false);
    expect(validateGoogleReviewUrl("https://evilg.page/r/x/review").ok).toBe(false);
  });

  it("rejects a google host that is not a maps or review page", () => {
    expect(validateGoogleReviewUrl("https://www.google.com/search?q=cafe").ok).toBe(false);
  });

  it("converts a bare Place ID to the write-review URL", () => {
    expect(validateGoogleReviewUrl("ChIJN1t_tDeuEmsRUsoyG83frY4")).toEqual({
      ok: true,
      url: "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4",
    });
  });

  it("rejects empty input with a message", () => {
    const r = validateGoogleReviewUrl("   ");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/required/i);
  });

  it("rejects text that is not a URL", () => {
    expect(validateGoogleReviewUrl("my cafe review page").ok).toBe(false);
  });
});

describe("validateGoogleReviewUrl hardening", () => {
  it.each([
    "https://maps.google.com/url?q=https://evil.com",
    "https://www.google.com/mapsevil",
    "https://evil.com@g.page/r/a/review",
    "https://g.page:8443/r/a/review",
  ])("rejects %s", (url) => {
    expect(validateGoogleReviewUrl(url).ok).toBe(false);
  });

  it("stores the normalised URL", () => {
    expect(validateGoogleReviewUrl("https://G.PAGE/r/abc/review")).toEqual({
      ok: true,
      url: "https://g.page/r/abc/review",
    });
  });

  it("encodes stray spaces in the query", () => {
    const r = validateGoogleReviewUrl("https://search.google.com/local/writereview?placeid=ChIJ x");
    expect(r.ok && !r.url.includes(" ")).toBe(true);
  });
});
