import { describe, expect, it } from "vitest";
import { pickDraftGenerator } from "@/server/draft-generator";
import { refineReview, ruleDraftGenerator } from "@/server/rule-refiner";
import { afterEach, vi } from "vitest";

const base = { rating: 4, tags: [] as string[], comment: "", language: "en" as const, tone: "natural" as const, businessName: "Cafe" };

afterEach(() => vi.unstubAllEnvs());

describe("rule-based review tidier (no AI)", () => {
  it("fixes spacing, capitals, punctuation and the pronoun i", () => {
    const r = refineReview({ ...base, comment: "  the dosa was good ,but i waited   40 mins!!!   staff was polite  " });
    expect(r.draft).toBe("The dosa was good, but I waited 40 mins! Staff was polite.");
  });

  it("keeps every word of a complaint and does not add praise", () => {
    const r = refineReview({ ...base, rating: 1, comment: "food was cold. bill was wrong" });
    expect(r.draft).toBe("Food was cold. Bill was wrong.");
  });

  it("turns shouting into sentence case", () => {
    expect(refineReview({ ...base, comment: "WORST SERVICE EVER. NEVER AGAIN" }).draft).toBe("Worst service ever. Never again.");
  });

  it("fixes a few common chat spellings", () => {
    expect(refineReview({ ...base, comment: "nyc place, gud food bcoz the chef is gr8. u should try" }).draft).toBe(
      "Nice place, good food because the chef is great. You should try.",
    );
  });

  it("removes phone numbers and email addresses", () => {
    const d = refineReview({ ...base, comment: "call me on 9847012345 or a.b@x.in about the bill" }).draft;
    expect(d).not.toMatch(/9847012345|a\.b@x\.in/);
    expect(d).toContain("about the bill");
  });

  it("mentions picked topics the comment didn't cover, neutrally", () => {
    expect(refineReview({ ...base, tags: ["Food quality", "Waiting time"], comment: "the waiting time was long" }).draft).toBe(
      "The waiting time was long. Also worth mentioning: food quality.",
    );
    expect(refineReview({ ...base, tags: ["Food quality", "Cleanliness"], comment: "" }).draft).toBe(
      "Worth mentioning: food quality and cleanliness.",
    );
  });

  it("asks for more detail when there is nothing to work with", () => {
    expect(refineReview({ ...base, comment: "  ...  " })).toEqual({ draft: "", needsMoreDetail: true });
  });

  it("handles Malayalam by fixing only spacing and punctuation", () => {
    const r = refineReview({ ...base, language: "ml", tags: ["വൃത്തി"], comment: "  ഭക്ഷണം നല്ലതായിരുന്നു ,പക്ഷേ   വൈകി  " });
    expect(r.draft.startsWith("ഭക്ഷണം നല്ലതായിരുന്നു, പക്ഷേ വൈകി.")).toBe(true);
    expect(r.draft).toContain("വൃത്തി");
  });

  it("is the default when no AI key is configured, and AI keys still switch to AI", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("DRAFT_API_KEY", "");
    expect(pickDraftGenerator().model).toBe("rules-v1");
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-test");
    expect(pickDraftGenerator().model).toBe("claude-haiku-5-5");
    vi.stubEnv("DRAFT_PROVIDER", "rules");
    expect(pickDraftGenerator().model).toBe("rules-v1");
    expect(await ruleDraftGenerator.generate({ ...base, comment: "ok food" })).toEqual({ draft: "Ok food.", needsMoreDetail: false });
  });
});

describe("rating-graded topics", () => {
  it("writes the picked phrase for each topic the comment did not mention", () => {
    const r = refineReview({ ...base, rating: 5, tags: ["Cleanliness: Spotless", "Pricing: Fair"], comment: "lovely place" });
    expect(r.draft).toBe("Lovely place. Cleanliness: spotless. Pricing: fair.");
  });
  it("skips a phrase the customer already wrote", () => {
    const r = refineReview({ ...base, rating: 5, tags: ["Cleanliness: Spotless"], comment: "Everything was spotless" });
    expect(r.draft).toBe("Everything was spotless.");
  });
  it("works with no comment", () => {
    expect(refineReview({ ...base, rating: 1, tags: ["Cleanliness: Very dirty"], comment: "" }).draft).toBe("Cleanliness: very dirty.");
  });
});
