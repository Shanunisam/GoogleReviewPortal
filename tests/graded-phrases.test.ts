import { describe, expect, it } from "vitest";
import { BUSINESS_CATEGORIES } from "@/lib/categories";
import { PHRASES, phraseFor } from "@/lib/graded-phrases";
import { tagsFor } from "@/lib/tags";

describe("graded phrases", () => {
  it("gives every topic of every business type a distinct English and Malayalam phrase per star", () => {
    for (const c of BUSINESS_CATEGORIES) {
      for (const tag of tagsFor(c.value)) {
        expect(PHRASES[tag.key], tag.key).toBeDefined();
        for (const lang of ["en", "ml"] as const) {
          const words = [1, 2, 3, 4, 5].map((r) => phraseFor(tag.key, r, lang));
          expect(words.every(Boolean)).toBe(true);
          expect(new Set(words).size, `${tag.key} ${lang}`).toBeGreaterThanOrEqual(4);
        }
      }
    }
  });
  it("grades cleanliness as asked", () => {
    expect([1, 2, 3, 4, 5].map((r) => phraseFor("cleanliness", r, "en"))).toEqual([
      "Very dirty",
      "Needs cleaning",
      "Clean, but needs improvement",
      "Neatly cleaned",
      "Spotless",
    ]);
  });
  it("falls back for unknown topics and bad ratings", () => {
    expect(phraseFor("nope", 5, "en")).toBe("Very good");
    expect(phraseFor("cleanliness", 9, "en")).toBe("Clean, but needs improvement");
  });
});
