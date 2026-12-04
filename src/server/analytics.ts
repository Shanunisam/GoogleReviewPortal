import { and, count, eq, gte, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { businesses, events, feedbackResponses, feedbackSessions, qrCodes, qrScans } from "@/db/schema";
import { tagsFor } from "@/lib/tags";
import { requireMembership } from "./businesses";

export const WINDOWS = [7, 30, 90] as const;
export type Window = (typeof WINDOWS)[number];
const TZ = "Asia/Kolkata";

export type Funnel = {
  scans: number;
  sessions: number;
  submissions: number;
  privateFeedback: number;
  draftRequests: number;
  draftsCreated: number;
  copies: number;
  googleOpened: number;
  selfReported: number;
};

export type Analytics = {
  funnel: Funnel;
  ratings: Record<1 | 2 | 3 | 4 | 5, number>;
  daily: { date: string; count: number }[];
  topTags: { key: string; label: string; count: number }[];
  openAttention: number;
};

const EVENT_FIELDS = {
  private_submitted: "privateFeedback",
  draft_requested: "draftRequests",
  draft_created: "draftsCreated",
  draft_copied: "copies",
  google_opened: "googleOpened",
  posted_self_report: "selfReported",
} as const satisfies Record<string, keyof Funnel>;

const uuid = z.string().uuid();

/** Calendar dates (YYYY-MM-DD, India time) for the last `days` days, oldest first, ending today. */
function lastDays(days: number, now = new Date()): string[] {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  return Array.from({ length: days }, (_, i) => fmt.format(new Date(now.getTime() - (days - 1 - i) * 86_400_000)));
}

export async function getAnalytics(
  userId: string,
  businessId: string,
  opts: { days: number; locationId?: string },
): Promise<Analytics> {
  await requireMembership(userId, businessId);
  const days: Window = (WINDOWS as readonly number[]).includes(opts.days) ? (opts.days as Window) : 30;
  const dates = lastDays(days);
  // Start of the oldest day shown, in India time.
  const since = new Date(`${dates[0]}T00:00:00+05:30`);
  const loc = opts.locationId && uuid.safeParse(opts.locationId).success ? opts.locationId : undefined;

  const resp: SQL[] = [eq(feedbackResponses.businessId, businessId), gte(feedbackResponses.createdAt, since)];
  if (loc) resp.push(eq(feedbackResponses.locationId, loc));
  const sess: SQL[] = [eq(feedbackSessions.businessId, businessId), gte(feedbackSessions.startedAt, since)];
  if (loc) sess.push(eq(feedbackSessions.locationId, loc));
  const evt: SQL[] = [
    eq(events.businessId, businessId),
    gte(events.createdAt, since),
    inArray(events.type, Object.keys(EVENT_FIELDS)),
  ];
  if (loc) evt.push(eq(events.locationId, loc));
  const scan: SQL[] = [eq(qrScans.businessId, businessId), gte(qrScans.scannedAt, since)];
  if (loc) scan.push(eq(qrCodes.locationId, loc));

  const dayExpr = sql<string>`to_char(${feedbackResponses.createdAt} AT TIME ZONE ${sql.raw(`'${TZ}'`)}, 'YYYY-MM-DD')`;
  const tagExpr = sql<string>`unnest(${feedbackResponses.tags})`;

  const [[{ scans }], [{ sessions }], eventRows, ratingRows, dayRows, tagRows, [{ open }], [biz]] = await Promise.all([
    db
      .select({ scans: count() })
      .from(qrScans)
      .innerJoin(qrCodes, eq(qrCodes.id, qrScans.qrCodeId))
      .where(and(...scan)),
    db.select({ sessions: count() }).from(feedbackSessions).where(and(...sess)),
    db.select({ type: events.type, n: count() }).from(events).where(and(...evt)).groupBy(events.type),
    db
      .select({ rating: feedbackResponses.rating, n: count() })
      .from(feedbackResponses)
      .where(and(...resp))
      .groupBy(feedbackResponses.rating),
    db.select({ day: dayExpr, n: count() }).from(feedbackResponses).where(and(...resp)).groupBy(sql`1`),
    db
      .select({ key: tagExpr, n: count() })
      .from(feedbackResponses)
      .where(and(...resp))
      .groupBy(sql`1`)
      .orderBy(sql`count(*) desc`, sql`1`)
      .limit(8),
    db
      .select({ open: count() })
      .from(feedbackResponses)
      .where(
        and(
          eq(feedbackResponses.businessId, businessId),
          eq(feedbackResponses.needsAttention, true),
          inArray(feedbackResponses.status, ["new", "in_progress"]),
          ...(loc ? [eq(feedbackResponses.locationId, loc)] : []),
        ),
      ),
    db.select({ category: businesses.category }).from(businesses).where(eq(businesses.id, businessId)),
  ]);

  const funnel: Funnel = {
    scans,
    sessions,
    submissions: ratingRows.reduce((s, r) => s + r.n, 0),
    privateFeedback: 0,
    draftRequests: 0,
    draftsCreated: 0,
    copies: 0,
    googleOpened: 0,
    selfReported: 0,
  };
  for (const e of eventRows) funnel[EVENT_FIELDS[e.type as keyof typeof EVENT_FIELDS]] = e.n;

  const ratings = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Analytics["ratings"];
  for (const r of ratingRows) ratings[r.rating as 1 | 2 | 3 | 4 | 5] = r.n;

  const byDay = new Map(dayRows.map((d) => [d.day, d.n]));
  const labels = tagsFor(biz.category);
  return {
    funnel,
    ratings,
    daily: dates.map((date) => ({ date, count: byDay.get(date) ?? 0 })),
    topTags: tagRows.map((t) => ({ key: t.key, label: labels.find((l) => l.key === t.key)?.en ?? t.key, count: t.n })),
    openAttention: open,
  };
}
