import { and, count, eq, gte } from "drizzle-orm";
import { db } from "@/db/client";
import { reviewDrafts } from "@/db/schema";
import { tagsFor } from "@/lib/tags";
import { anthropicDraftGenerator, type DraftGenerator } from "./draft-generator";
import { logEvent, resolveSession, saveFeedbackFor } from "./feedback";

export const MAX_DRAFTS_PER_SESSION = 5;
export const MAX_DRAFTS_PER_BUSINESS_HOUR = 300;
const MAX_DRAFT_CHARS = 1200;
const MIN_COMMENT_CHARS = 15;

export type DraftInput = {
  rating: number;
  tags: string[];
  comment: string;
  language: "en" | "ml";
  tone: "natural" | "concise" | "detailed";
};

export type DraftOutcome = { kind: "draft"; draft: string } | { kind: "needs_detail" } | { kind: "unavailable" };

function cap(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_DRAFT_CHARS) return t;
  const cut = t.slice(0, MAX_DRAFT_CHARS);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("। "));
  return (lastStop > MAX_DRAFT_CHARS / 2 ? cut.slice(0, lastStop + 1) : cut).trim();
}

export async function createDraft(
  token: string,
  slug: string,
  input: DraftInput,
  gen: DraftGenerator = anthropicDraftGenerator,
): Promise<DraftOutcome> {
  const ctx = await resolveSession(token, slug);
  // The customer's own answers are feedback for the business whether or not a draft is produced.
  await saveFeedbackFor(ctx, { rating: input.rating, tags: input.tags, comment: input.comment, kind: "public" });

  if (input.tags.length === 0 && input.comment.trim().length < MIN_COMMENT_CHARS) {
    return { kind: "needs_detail" };
  }

  const [{ n: sessionCount }] = await db
    .select({ n: count() })
    .from(reviewDrafts)
    .where(eq(reviewDrafts.sessionId, ctx.sessionId));
  const [{ n: businessCount }] = await db
    .select({ n: count() })
    .from(reviewDrafts)
    .where(
      and(
        eq(reviewDrafts.businessId, ctx.location.businessId),
        gte(reviewDrafts.createdAt, new Date(Date.now() - 3600_000)),
      ),
    );
  if (sessionCount >= MAX_DRAFTS_PER_SESSION || businessCount >= MAX_DRAFTS_PER_BUSINESS_HOUR) {
    return { kind: "unavailable" };
  }

  const language = input.language === "ml" ? "ml" : "en";
  const labels = tagsFor(ctx.location.category)
    .filter((t) => input.tags.includes(t.key))
    .map((t) => t[language]);

  let result;
  try {
    result = await gen.generate({
      rating: input.rating,
      tags: labels,
      comment: input.comment.slice(0, 1000),
      language,
      tone: input.tone,
      businessName: ctx.location.businessName,
    });
  } catch (e) {
    console.error("draft generation failed", e);
    await logEvent(ctx, "draft_failed");
    return { kind: "unavailable" };
  }

  if (result.needsMoreDetail) return { kind: "needs_detail" };
  const draft = cap(result.draft);
  if (!draft) return { kind: "unavailable" };

  await db.insert(reviewDrafts).values({
    businessId: ctx.location.businessId,
    sessionId: ctx.sessionId,
    language,
    tone: input.tone,
    sourceText: `rating=${input.rating}; tags=${labels.join(", ")}; comment=${input.comment.slice(0, 1000)}`,
    draftText: draft,
    model: gen.model,
  });
  await logEvent(ctx, "draft_created", { tone: input.tone, language });
  return { kind: "draft", draft };
}
