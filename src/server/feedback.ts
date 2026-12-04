import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { events, feedbackResponses, feedbackSessions, qrCodes } from "@/db/schema";
import { getPublicLocation, type PublicLocation } from "@/lib/public-location";
import { normalizeQrCode } from "@/lib/qr-code";
import { isValidTag } from "@/lib/tags";
import { invalid, notFound } from "./errors";

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export type Language = "en" | "ml";
export type SessionCtx = { sessionId: string; location: PublicLocation; language: Language };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(
  slug: string,
  opts: { qrCode?: string | null; language: Language },
): Promise<{ token: string }> {
  const location = await getPublicLocation(slug);
  if (!location) throw notFound("This page is not available.");

  let qrCodeId: string | null = null;
  const code = opts.qrCode ? normalizeQrCode(opts.qrCode) : null;
  if (code) {
    const [q] = await db
      .select({ id: qrCodes.id })
      .from(qrCodes)
      .where(and(eq(qrCodes.code, code), eq(qrCodes.locationId, location.locationId)))
      .limit(1);
    qrCodeId = q?.id ?? null;
  }

  const token = randomBytes(32).toString("base64url");
  const [s] = await db
    .insert(feedbackSessions)
    .values({
      businessId: location.businessId,
      locationId: location.locationId,
      qrCodeId,
      tokenHash: hashToken(token),
      language: opts.language === "ml" ? "ml" : "en",
    })
    .returning({ id: feedbackSessions.id });
  await db.insert(events).values({
    businessId: location.businessId,
    locationId: location.locationId,
    sessionId: s.id,
    type: "session_started",
    metadata: { viaQr: !!qrCodeId },
  });
  return { token };
}

export async function resolveSession(token: string, slug: string): Promise<SessionCtx> {
  if (!token || token.length > 100) throw notFound("Session expired. Please scan the code again.");
  const [s] = await db
    .select()
    .from(feedbackSessions)
    .where(eq(feedbackSessions.tokenHash, hashToken(token)))
    .limit(1);
  if (!s || Date.now() - s.startedAt.getTime() > SESSION_TTL_MS) {
    throw notFound("Session expired. Please scan the code again.");
  }
  const location = await getPublicLocation(slug);
  if (!location || location.locationId !== s.locationId) throw notFound("Session expired. Please scan the code again.");
  return { sessionId: s.id, location, language: s.language === "ml" ? "ml" : "en" };
}

const feedbackInput = z.object({
  rating: z.number().int().min(1, "Please choose a star rating.").max(5, "Please choose a star rating."),
  tags: z.array(z.string()).max(20).default([]),
  comment: z.string().max(1000, "Please keep your comments under 1000 characters.").default(""),
  kind: z.enum(["private", "public"]),
  contact: z
    .object({
      name: z.string().max(120).default(""),
      contact: z.string().max(160).default(""),
      consent: z.boolean(),
    })
    .optional(),
});

export type FeedbackInput = z.input<typeof feedbackInput>;

export type SaveResult = { responseId: string; shouldNotify: boolean };

export async function saveFeedback(token: string, slug: string, input: FeedbackInput): Promise<SaveResult> {
  const ctx = await resolveSession(token, slug);
  return saveFeedbackFor(ctx, input);
}

export async function saveFeedbackFor(ctx: SessionCtx, input: FeedbackInput): Promise<SaveResult> {
  const parsed = feedbackInput.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0].message);
  const v = parsed.data;
  const tags = [...new Set(v.tags)];
  if (tags.some((t) => !isValidTag(ctx.location.category, t))) throw invalid("Unknown option selected.");

  const name = v.contact?.name.trim() || null;
  const contactDetail = v.contact?.contact.trim() || null;
  const consented = v.contact?.consent === true && Boolean(name || contactDetail);
  const contactFields = {
    customerName: consented ? name : null,
    customerContact: consented ? contactDetail : null,
    contactConsent: consented,
  };
  const values = {
    businessId: ctx.location.businessId,
    locationId: ctx.location.locationId,
    sessionId: ctx.sessionId,
    rating: v.rating,
    tags,
    comment: v.comment.trim(),
    kind: v.kind,
    needsAttention: v.rating <= 2,
    ...contactFields,
  };
  // A later public save (Google path, AI draft) must never turn private feedback public
  // or wipe contact details the customer chose to share; only the private form sets those.
  const updateSet = {
    rating: values.rating,
    tags: values.tags,
    comment: values.comment,
    needsAttention: values.needsAttention,
    kind: sql`CASE WHEN ${feedbackResponses.kind} = 'private' THEN 'private'::feedback_kind ELSE excluded.kind END`,
    ...(v.contact ? contactFields : {}),
    updatedAt: new Date(),
  };

  const [row] = await db
    .insert(feedbackResponses)
    .values(values)
    .onConflictDoUpdate({ target: feedbackResponses.sessionId, set: updateSet })
    .returning({ id: feedbackResponses.id, inserted: sql<boolean>`(xmax = 0)` });

  if (v.kind === "private") {
    const first = await db
      .update(feedbackSessions)
      .set({ completedAt: new Date() })
      .where(and(eq(feedbackSessions.id, ctx.sessionId), isNull(feedbackSessions.completedAt)))
      .returning({ id: feedbackSessions.id });
    if (first.length) {
      await logEvent(ctx, "private_submitted", { rating: v.rating });
      return { responseId: row.id, shouldNotify: true };
    }
  }
  // A brand-new low rating alerts the owner even when the customer chose the Google path.
  return { responseId: row.id, shouldNotify: row.inserted && v.rating <= 2 };
}

export const PUBLIC_EVENTS = ["google_opened", "draft_copied", "copy_failed", "posted_self_report"] as const;
export type PublicEvent = (typeof PUBLIC_EVENTS)[number];

export async function recordEvent(token: string, slug: string, type: PublicEvent): Promise<void> {
  if (!PUBLIC_EVENTS.includes(type)) throw invalid("Unknown event");
  const ctx = await resolveSession(token, slug);
  await logEvent(ctx, type);
  if (type === "posted_self_report") {
    // Self-reported only; never treated as verified Google publication (PRD §19.10).
    await db
      .update(feedbackResponses)
      .set({ postedSelfReport: true })
      .where(eq(feedbackResponses.sessionId, ctx.sessionId));
  }
}

export async function logEvent(ctx: SessionCtx, type: string, metadata?: Record<string, string | number | boolean>) {
  await db.insert(events).values({
    businessId: ctx.location.businessId,
    locationId: ctx.location.locationId,
    sessionId: ctx.sessionId,
    type,
    metadata: metadata ?? null,
  });
}
