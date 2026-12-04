import { and, asc, count, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import {
  businesses,
  feedbackNotes,
  feedbackResponses,
  feedbackStatusEnum,
  locations,
  reviewDrafts,
  user,
  type FeedbackStatus,
} from "@/db/schema";
import { phraseFor } from "@/lib/graded-phrases";
import { tagsFor } from "@/lib/tags";
import { requireMembership } from "./businesses";
import { invalid, notFound } from "./errors";

export const PAGE_SIZE = 25;

export type InboxFilter = {
  locationId?: string;
  rating?: number;
  status?: FeedbackStatus;
  needsAttention?: boolean;
  kind?: "private" | "public";
  q?: string;
  from?: Date;
  to?: Date;
  page?: number;
};

export type InboxItem = {
  id: string;
  createdAt: Date;
  locationName: string;
  rating: number;
  tags: string[];
  commentPreview: string;
  kind: "private" | "public";
  status: FeedbackStatus;
  needsAttention: boolean;
  hasContact: boolean;
};

export type FeedbackDetail = InboxItem & {
  comment: string;
  tagLabels: string[];
  contact: { name: string | null; detail: string | null } | null;
  postedSelfReport: boolean;
  drafted: boolean;
  notes: { id: string; authorName: string; note: string; createdAt: Date }[];
};

const uuid = z.string().uuid();
const statusSchema = z.enum(feedbackStatusEnum.enumValues);

function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const itemColumns = {
  id: feedbackResponses.id,
  createdAt: feedbackResponses.createdAt,
  locationName: locations.name,
  rating: feedbackResponses.rating,
  tags: feedbackResponses.tags,
  comment: feedbackResponses.comment,
  kind: feedbackResponses.kind,
  status: feedbackResponses.status,
  needsAttention: feedbackResponses.needsAttention,
  contactConsent: feedbackResponses.contactConsent,
};

type Row = { comment: string; contactConsent: boolean } & Omit<InboxItem, "commentPreview" | "hasContact">;

function toItem(r: Row): InboxItem {
  const { comment, contactConsent, ...rest } = r;
  return {
    ...rest,
    commentPreview: comment.length > 140 ? `${comment.slice(0, 139)}…` : comment,
    hasContact: contactConsent,
  };
}

export async function listFeedback(
  userId: string,
  businessId: string,
  f: InboxFilter,
): Promise<{ items: InboxItem[]; total: number }> {
  await requireMembership(userId, businessId);
  const where: SQL[] = [eq(feedbackResponses.businessId, businessId)];
  if (f.locationId && uuid.safeParse(f.locationId).success) where.push(eq(feedbackResponses.locationId, f.locationId));
  if (f.rating && f.rating >= 1 && f.rating <= 5) where.push(eq(feedbackResponses.rating, f.rating));
  if (f.status && statusSchema.safeParse(f.status).success) where.push(eq(feedbackResponses.status, f.status));
  if (f.needsAttention) where.push(eq(feedbackResponses.needsAttention, true));
  if (f.kind === "private" || f.kind === "public") where.push(eq(feedbackResponses.kind, f.kind));
  const q = f.q?.trim().slice(0, 100);
  if (q) where.push(ilike(feedbackResponses.comment, `%${escapeLike(q)}%`));
  if (f.from) where.push(gte(feedbackResponses.createdAt, f.from));
  if (f.to) where.push(lte(feedbackResponses.createdAt, f.to));
  const cond = and(...where);
  const page = Math.max(1, Math.floor(f.page ?? 1));

  const [rows, [{ n }]] = await Promise.all([
    db
      .select(itemColumns)
      .from(feedbackResponses)
      .innerJoin(locations, eq(locations.id, feedbackResponses.locationId))
      .where(cond)
      .orderBy(desc(feedbackResponses.createdAt), desc(feedbackResponses.id))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(feedbackResponses).where(cond),
  ]);
  return { items: rows.map(toItem), total: n };
}

async function requireOwnResponse(businessId: string, id: string) {
  if (!uuid.safeParse(id).success) throw notFound("Feedback not found");
  const [r] = await db
    .select({ id: feedbackResponses.id })
    .from(feedbackResponses)
    .where(and(eq(feedbackResponses.id, id), eq(feedbackResponses.businessId, businessId)))
    .limit(1);
  if (!r) throw notFound("Feedback not found");
}

export async function getFeedbackDetail(userId: string, businessId: string, id: string): Promise<FeedbackDetail> {
  await requireMembership(userId, businessId);
  await requireOwnResponse(businessId, id);
  const [r] = await db
    .select({
      ...itemColumns,
      customerName: feedbackResponses.customerName,
      customerContact: feedbackResponses.customerContact,
      postedSelfReport: feedbackResponses.postedSelfReport,
      sessionId: feedbackResponses.sessionId,
      category: businesses.category,
    })
    .from(feedbackResponses)
    .innerJoin(locations, eq(locations.id, feedbackResponses.locationId))
    .innerJoin(businesses, eq(businesses.id, feedbackResponses.businessId))
    .where(eq(feedbackResponses.id, id))
    .limit(1);

  const [notes, [{ drafts }]] = await Promise.all([
    db
      .select({ id: feedbackNotes.id, authorName: user.name, note: feedbackNotes.note, createdAt: feedbackNotes.createdAt })
      .from(feedbackNotes)
      .innerJoin(user, eq(user.id, feedbackNotes.userId))
      .where(eq(feedbackNotes.feedbackResponseId, id))
      .orderBy(asc(feedbackNotes.createdAt)),
    db.select({ drafts: count() }).from(reviewDrafts).where(eq(reviewDrafts.sessionId, r.sessionId)),
  ]);

  const { customerName, customerContact, postedSelfReport, sessionId: _s, category, ...rest } = r;
  void _s;
  const labels = tagsFor(category);
  return {
    ...toItem(rest),
    comment: rest.comment,
    tagLabels: rest.tags.map((k) => `${labels.find((t) => t.key === k)?.en ?? k}: ${phraseFor(k, rest.rating, "en")}`),
    contact: rest.contactConsent ? { name: customerName, detail: customerContact } : null,
    postedSelfReport,
    drafted: drafts > 0,
    notes,
  };
}

export async function updateFeedbackStatus(
  userId: string,
  businessId: string,
  id: string,
  status: FeedbackStatus,
): Promise<void> {
  await requireMembership(userId, businessId);
  if (!statusSchema.safeParse(status).success) throw invalid("Unknown status");
  await requireOwnResponse(businessId, id);
  await db
    .update(feedbackResponses)
    .set({ status })
    .where(and(eq(feedbackResponses.id, id), eq(feedbackResponses.businessId, businessId)));
}

export async function addFeedbackNote(userId: string, businessId: string, id: string, note: string): Promise<void> {
  await requireMembership(userId, businessId);
  const text = note.trim();
  if (!text) throw invalid("Write a note first.");
  if (text.length > 2000) throw invalid("Notes can be up to 2000 characters.");
  await requireOwnResponse(businessId, id);
  await db.insert(feedbackNotes).values({ businessId, feedbackResponseId: id, userId, note: text });
}
