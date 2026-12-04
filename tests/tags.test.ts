import { describe, expect, it } from "vitest";
import { BUSINESS_CATEGORIES } from "@/lib/categories";
import { isValidTag, tagsFor } from "@/lib/tags";

describe("neutral tag catalogue", () => {
  it.each(BUSINESS_CATEGORIES.map((c) => c.value))("%s has at least five tags with both languages", (cat) => {
    const tags = tagsFor(cat);
    expect(tags.length).toBeGreaterThanOrEqual(5);
    for (const t of tags) {
      expect(t.en.length).toBeGreaterThan(0);
      expect(t.ml.length).toBeGreaterThan(0);
    }
  });

  it("falls back to the 'other' set for unknown categories", () => {
    expect(tagsFor("unknown")).toEqual(tagsFor("other"));
  });

  it("includes the PRD restaurant attributes", () => {
    const keys = tagsFor("restaurant").map((t) => t.key);
    expect(keys).toEqual(expect.arrayContaining(["food_quality", "waiting_time", "cleanliness", "value_for_money"]));
  });

  it("uses neutral attributes, never praise or complaints", () => {
    for (const c of BUSINESS_CATEGORIES) {
      for (const t of tagsFor(c.value)) {
        expect(t.en).not.toMatch(/great|tasty|bad|slow|friendly|rude|excellent|poor|best|worst/i);
      }
    }
  });

  it("validates tag keys per category", () => {
    expect(isValidTag("restaurant", "food_quality")).toBe(true);
    expect(isValidTag("salon", "food_quality")).toBe(false);
    expect(isValidTag("restaurant", "nope")).toBe(false);
  });
});
