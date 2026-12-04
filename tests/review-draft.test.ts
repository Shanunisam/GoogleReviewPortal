import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { feedbackResponses, reviewDrafts } from "@/db/schema";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import type { DraftGenerator, DraftRequest } from "@/server/draft-generator";
import { startSession } from "@/server/feedback";
import { createDraft } from "@/server/review-draft";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

function fakeGen(out: { draft: string; needsMoreDetail?: boolean } | Error) {
  const calls: DraftRequest[] = [];
  const gen: DraftGenerator = {
    model: "fake",
    async generate(req) {
      calls.push(req);
      if (out instanceof Error) throw out;
      return { draft: out.draft, needsMoreDetail: out.needsMoreDetail ?? false };
    },
  };
  return { gen, calls };
}

async function setup(language: "en" | "ml" = "en") {
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const { token } = await startSession(loc.slug, { language });
  return { slug: loc.slug, token };
}

const input = {
  rating: 3,
  tags: ["food_quality", "waiting_time"],
  comment: "Food was good but we waited 40 minutes",
  language: "en" as const,
  tone: "natural" as const,
};

describe("createDraft", () => {
  it("asks for more detail when only a rating is given, without calling the model", async () => {
    const { slug, token } = await setup();
    const { gen, calls } = fakeGen({ draft: "x" });
    const r = await createDraft(token, slug, { ...input, tags: [], comment: " ok " }, gen);
    expect(r).toEqual({ kind: "needs_detail" });
    expect(calls).toHaveLength(0);
  });

  it("returns and stores a draft built from the customer's input", async () => {
    const { slug, token } = await setup();
    const { gen, calls } = fakeGen({ draft: "  The food was good, but we waited about 40 minutes.  " });
    const r = await createDraft(token, slug, input, gen);
    expect(r).toEqual({ kind: "draft", draft: "The food was good, but we waited about 40 minutes." });
    expect(calls[0]).toMatchObject({ rating: 3, tags: ["Food quality: Average", "Waiting time: A bit of a wait"], businessName: "Cafe" });
    const [d] = await db.select().from(reviewDrafts);
    expect(d.model).toBe("fake");
    const [f] = await db.select().from(feedbackResponses);
    expect(f.kind).toBe("public");
  });

  it("passes Malayalam tag labels when the customer chose Malayalam", async () => {
    const { slug, token } = await setup("ml");
    const { gen, calls } = fakeGen({ draft: "നല്ല ഭക്ഷണം" });
    await createDraft(token, slug, { ...input, language: "ml" }, gen);
    expect(calls[0].tags[0]).toBe("ഭക്ഷണത്തിന്റെ ഗുണനിലവാരം: ശരാശരി");
    expect(calls[0].language).toBe("ml");
  });

  it("falls back when the model fails, keeping the feedback", async () => {
    const { slug, token } = await setup();
    const { gen } = fakeGen(new Error("timeout"));
    expect(await createDraft(token, slug, input, gen)).toEqual({ kind: "unavailable" });
    expect(await db.select().from(feedbackResponses)).toHaveLength(1);
  });

  it("treats an empty model answer as unavailable", async () => {
    const { slug, token } = await setup();
    const { gen } = fakeGen({ draft: "   " });
    expect(await createDraft(token, slug, input, gen)).toEqual({ kind: "unavailable" });
  });

  it("passes the model's needs-more-detail answer through", async () => {
    const { slug, token } = await setup();
    const { gen } = fakeGen({ draft: "", needsMoreDetail: true });
    expect(await createDraft(token, slug, input, gen)).toEqual({ kind: "needs_detail" });
  });

  it("caps very long drafts at 1200 characters", async () => {
    const { slug, token } = await setup();
    const { gen } = fakeGen({ draft: "a ".repeat(2000) });
    const r = await createDraft(token, slug, input, gen);
    expect(r.kind === "draft" && r.draft.length <= 1200).toBe(true);
  });

  it("allows at most five drafts per session", async () => {
    const { slug, token } = await setup();
    const { gen, calls } = fakeGen({ draft: "ok" });
    for (let i = 0; i < 5; i++) expect((await createDraft(token, slug, input, gen)).kind).toBe("draft");
    expect(await createDraft(token, slug, input, gen)).toEqual({ kind: "unavailable" });
    expect(calls).toHaveLength(5);
  });
});
