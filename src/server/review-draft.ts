import { createHash } from "node:crypto";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { events, reviewDrafts } from "@/db/schema";
import { phraseFor } from "@/lib/graded-phrases";
import { tagsFor } from "@/lib/tags";
import { pickDraftGenerator, type DraftGenerator } from "./draft-generator";
import { getEntitlements } from "./billing";
import { invalid } from "./errors";
import { logEvent, resolveSession, saveFeedbackFor, type SaveResult } from "./feedback";

export const MAX_DRAFTS_PER_SESSION = 5;
export const MAX_DRAFTS_PER_BUSINESS_HOUR = 300;
/** Per client (hashed IP) per hour, across sessions, so new sessions don't reset the limit. */
export const MAX_DRAFTS_PER_CLIENT_HOUR = 20;
const MAX_DRAFT_CHARS = 1200;
const MIN_COMMENT_CHARS = 15;

const draftInput = z.object({
  rating: z.number().int().min(1).max(5),
  tags: z.array(z.string()).max(20).default([]),
  comment: z.string().max(1000).default(""),
  language: z.enum(["en", "ml"]),
  tone: z.enum(["natural", "concise", "detailed"]),
});

export type DraftInput = z.input<typeof draftInput>;
export type DraftOptions = { clientKey?: string | null; onFeedbackSaved?: (r: SaveResult) => void };

export type DraftOutcome = { kind: "draft"; draft: string } | { kind: "needs_detail" } | { kind: "unavailable" };

function cap(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_DRAFT_CHARS) return t;
  const cut = t.slice(0, MAX_DRAFT_CHARS);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return (lastStop > MAX_DRAFT_CHARS / 2 ? cut.slice(0, lastStop + 1) : cut).trim();
}

const hourAgo = () => new Date(Date.now() - 3600_000);

function hashClient(key: string): string {
  return createHash("sha256").update(`draft-client:${process.env.BETTER_AUTH_SECRET ?? ""}:${key}`).digest("hex").slice(0, 32);
}

async function countAttempts(where: ReturnType<typeof and>) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(events)
    .where(and(eq(events.type, "draft_requested"), where));
  return n;
}

export async function createDraft(
  token: string,
  slug: string,
  rawInput: DraftInput,
  gen: DraftGenerator = pickDraftGenerator(),
  opts: DraftOptions = {},
): Promise<DraftOutcome> {
  const parsed = draftInput.safeParse(rawInput);
  if (!parsed.success) throw invalid("Please check your answers and try again.");
  const input = parsed.data;
  const ctx = await resolveSession(token, slug);
  // The customer's own answers are feedback for the business whether or not a draft is produced.
  const saved = await saveFeedbackFor(ctx, { rating: input.rating, tags: input.tags, comment: input.comment, kind: "public" });
  opts.onFeedbackSaved?.(saved);

  if (input.tags.length === 0 && input.comment.trim().length < MIN_COMMENT_CHARS) {
    return { kind: "needs_detail" };
  }

  // Plans without AI drafts (or lapsed/suspended ones) still let customers write their own review.
  if (!(await getEntitlements(ctx.location.businessId)).aiDrafts) return { kind: "unavailable" };

  // Reserve an attempt before calling the model, then count. Every model call counts, whatever
  // its outcome, and concurrent requests each see the others' reservations.
  const client = opts.clientKey ? hashClient(opts.clientKey) : null;
  await logEvent(ctx, "draft_requested", client ? { client } : undefined);
  const [sessionN, businessN, clientN] = await Promise.all([
    countAttempts(eq(events.sessionId, ctx.sessionId)),
    countAttempts(and(eq(events.businessId, ctx.location.businessId), gte(events.createdAt, hourAgo()))),
    client
      ? countAttempts(and(sql`${events.metadata}->>'client' = ${client}`, gte(events.createdAt, hourAgo())))
      : Promise.resolve(0),
  ]);
  if (
    sessionN > MAX_DRAFTS_PER_SESSION ||
    businessN > MAX_DRAFTS_PER_BUSINESS_HOUR ||
    clientN > MAX_DRAFTS_PER_CLIENT_HOUR
  ) {
    return { kind: "unavailable" };
  }

  const language = input.language;
  const labels = tagsFor(ctx.location.category)
    .filter((t) => input.tags.includes(t.key))
    .map((t) => `${t[language]}: ${phraseFor(t.key, input.rating, language)}`);

  let result;
  try {
    result = await gen.generate({
      rating: input.rating,
      tags: labels,
      comment: input.comment,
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
    sourceText: `rating=${input.rating}; tags=${labels.join(", ")}; comment=${input.comment}`,
    draftText: draft,
    model: gen.model,
  });
  await logEvent(ctx, "draft_created", { tone: input.tone, language });
  return { kind: "draft", draft };
}
