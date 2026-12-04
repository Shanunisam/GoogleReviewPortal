import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate, STATUS_LABELS, stars } from "@/components/dashboard/format";
import type { FeedbackStatus } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { listLocations } from "@/server/businesses";
import { listFeedback, PAGE_SIZE } from "@/server/inbox";

type Search = Record<string, string | undefined>;

export default async function InboxPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<Search>;
}) {
  const { businessId } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const page = Math.max(1, Number(sp.page) || 1);
  const filter = {
    rating: sp.rating ? Number(sp.rating) : undefined,
    status: (sp.status || undefined) as FeedbackStatus | undefined,
    needsAttention: sp.attention === "1",
    kind: sp.kind === "private" || sp.kind === "public" ? (sp.kind as "private" | "public") : undefined,
    locationId: sp.location || undefined,
    q: sp.q || undefined,
    page,
  };
  const [{ items, total }, locs] = await Promise.all([
    listFeedback(user.id, businessId, filter).catch(() => notFound()),
    listLocations(user.id, businessId).catch(() => notFound()),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    u.set("page", String(p));
    return `?${u}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Feedback inbox</h1>
      <form className="card grid grid-cols-2 gap-2 sm:grid-cols-3" method="get">
        <input name="q" defaultValue={sp.q} placeholder="Search comments" className="input col-span-2 sm:col-span-3" aria-label="Search comments" />
        <select name="rating" defaultValue={sp.rating ?? ""} className="input" aria-label="Rating">
          <option value="">All ratings</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} star{n > 1 ? "s" : ""}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={sp.status ?? ""} className="input" aria-label="Status">
          <option value="">Any status</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select name="kind" defaultValue={sp.kind ?? ""} className="input" aria-label="Type">
          <option value="">All types</option>
          <option value="private">Private only</option>
          <option value="public">Went to Google path</option>
        </select>
        {locs.length > 1 && (
          <select name="location" defaultValue={sp.location ?? ""} className="input" aria-label="Location">
            <option value="">All locations</option>
            {locs.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="attention" value="1" defaultChecked={sp.attention === "1"} />
          Needs attention only
        </label>
        <div className="col-span-2 flex gap-2 sm:col-span-3">
          <button className="btn-primary" type="submit">
            Filter
          </button>
          <Link href={`/dashboard/${businessId}/inbox`} className="btn-secondary">
            Clear
          </Link>
        </div>
      </form>

      <p className="text-sm text-slate-500">
        {total} feedback{total === 1 ? "" : " items"}
      </p>
      {items.length === 0 ? (
        <p className="card text-sm text-slate-600">No feedback matches. When customers scan your QR code, their feedback appears here.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={`/dashboard/${businessId}/inbox/${i.id}`} className="card block hover:border-teal-600">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-amber-500" aria-label={`${i.rating} stars`}>
                    {stars(i.rating)}
                  </span>
                  {i.needsAttention && i.status !== "resolved" && i.status !== "closed" && (
                    <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Needs attention</span>
                  )}
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{i.kind === "private" ? "Private" : "Google path"}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{STATUS_LABELS[i.status]}</span>
                  {i.hasContact && <span className="text-xs text-teal-700">Can contact</span>}
                  <span className="ml-auto text-xs text-slate-500">
                    {i.locationName} · {formatDate(i.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-800">{i.commentPreview || <em className="text-slate-500">No comment</em>}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1 ? <Link href={qs(page - 1)} className="text-teal-700 underline">← Newer</Link> : <span />}
          <span className="text-slate-500">
            Page {page} of {pages}
          </span>
          {page < pages ? <Link href={qs(page + 1)} className="text-teal-700 underline">Older →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
