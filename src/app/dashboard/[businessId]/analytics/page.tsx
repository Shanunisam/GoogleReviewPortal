import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getAnalytics, WINDOWS, type Funnel } from "@/server/analytics";
import { listLocations } from "@/server/businesses";

const FUNNEL: { key: keyof Funnel; label: string }[] = [
  { key: "scans", label: "QR scans" },
  { key: "sessions", label: "Opened the feedback page" },
  { key: "submissions", label: "Gave a rating" },
  { key: "privateFeedback", label: "Sent private feedback" },
  { key: "draftRequests", label: "Asked for writing help" },
  { key: "draftsCreated", label: "Got a draft" },
  { key: "copies", label: "Copied their review" },
  { key: "googleOpened", label: "Opened Google (not verified as posted)" },
  { key: "selfReported", label: "Said they posted (unverified)" },
];

export default async function AnalyticsPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ days?: string; location?: string }>;
}) {
  const { businessId } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const days = Number(sp.days) || 30;
  const [a, locs] = await Promise.all([
    getAnalytics(user.id, businessId, { days, locationId: sp.location }).catch(() => notFound()),
    listLocations(user.id, businessId).catch(() => notFound()),
  ]);
  const maxRating = Math.max(1, ...Object.values(a.ratings));
  const maxDay = Math.max(1, ...a.daily.map((d) => d.count));
  const maxTag = Math.max(1, ...a.topTags.map((t) => t.count));
  const href = (d: number) => `?days=${d}${sp.location ? `&location=${sp.location}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Analytics</h1>
        <div className="flex gap-1" role="group" aria-label="Period">
          {WINDOWS.map((d) => (
            <Link
              key={d}
              href={href(d)}
              aria-current={d === (WINDOWS as readonly number[]).find((w) => w === days) ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${d === days ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300"}`}
            >
              {d} days
            </Link>
          ))}
        </div>
      </div>
      {locs.length > 1 && (
        <form method="get" className="flex gap-2">
          <input type="hidden" name="days" value={days} />
          <select name="location" defaultValue={sp.location ?? ""} className="input" aria-label="Location">
            <option value="">All locations</option>
            {locs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <button className="btn-secondary" type="submit">
            Show
          </button>
        </form>
      )}

      {a.openAttention > 0 && (
        <Link href={`/dashboard/${businessId}/inbox?attention=1`} className="card border-red-300 bg-red-50 text-sm hover:border-red-500">
          <strong>{a.openAttention}</strong> low-rated feedback still open. Review them in the inbox →
        </Link>
      )}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {FUNNEL.map((f) => (
          <div key={f.key} className="card">
            <p className="text-2xl font-bold">{a.funnel[f.key]}</p>
            <p className="text-xs text-slate-600">{f.label}</p>
          </div>
        ))}
      </section>
      <p className="text-xs text-slate-500">
        Google doesn&apos;t tell us whether a review was actually posted, so these numbers count taps and what customers told us.
      </p>

      <section className="card">
        <h2 className="mb-3 font-semibold">Ratings</h2>
        <ul className="flex flex-col gap-1">
          {([5, 4, 3, 2, 1] as const).map((r) => (
            <li key={r} className="flex items-center gap-2 text-sm">
              <span className="w-8 shrink-0">{r}★</span>
              <span className="h-4 rounded bg-amber-400" style={{ width: `${(a.ratings[r] / maxRating) * 100}%`, minWidth: a.ratings[r] ? 4 : 0 }} />
              <span className="text-slate-600">{a.ratings[r]}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Feedback per day</h2>
        <div className="flex h-32 items-end gap-px" role="img" aria-label={`Feedback per day over the last ${days} days`}>
          {a.daily.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${d.count}`}
              className="flex-1 rounded-t bg-teal-600"
              style={{ height: `${(d.count / maxDay) * 100}%`, minHeight: d.count ? 2 : 0 }}
            />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-500">
          <span>{a.daily[0]?.date}</span>
          <span>{a.daily.at(-1)?.date}</span>
        </div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Topics customers picked</h2>
        {a.topTags.length === 0 ? (
          <p className="text-sm text-slate-600">No topics picked yet.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {a.topTags.map((t) => (
              <li key={t.key} className="flex items-center gap-2 text-sm">
                <span className="w-32 shrink-0 truncate">{t.label}</span>
                <span className="h-4 rounded bg-slate-500" style={{ width: `${(t.count / maxTag) * 100}%` }} />
                <span className="text-slate-600">{t.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
