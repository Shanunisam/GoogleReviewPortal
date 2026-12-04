import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate, STATUS_LABELS, stars } from "@/components/dashboard/format";
import { requireUser } from "@/lib/session";
import { getFeedbackDetail } from "@/server/inbox";
import { addNoteAction, setStatusAction } from "../actions";

export default async function FeedbackDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string; feedbackId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { businessId, feedbackId } = await params;
  const { error } = await searchParams;
  const user = await requireUser();
  const f = await getFeedbackDetail(user.id, businessId, feedbackId).catch(() => notFound());

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Link href={`/dashboard/${businessId}/inbox`} className="text-sm text-teal-700 underline">
        ← Inbox
      </Link>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <section className="card flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xl text-amber-500" aria-label={`${f.rating} stars`}>
            {stars(f.rating)}
          </span>
          {f.needsAttention && <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Needs attention</span>}
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{f.kind === "private" ? "Private feedback" : "Went to Google path"}</span>
        </div>
        <p className="text-xs text-slate-500">
          {f.locationName} · {formatDate(f.createdAt)}
        </p>
        {f.tagLabels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {f.tagLabels.map((t) => (
              <span key={t} className="rounded-full border border-slate-300 px-2 py-0.5 text-xs">
                {t}
              </span>
            ))}
          </div>
        )}
        <p className="whitespace-pre-wrap text-slate-900">{f.comment || <em className="text-slate-500">No comment written</em>}</p>
        {f.drafted && <p className="text-xs text-slate-500">The customer used the writing helper for a Google review draft.</p>}
        {f.postedSelfReport && (
          <p className="text-xs text-slate-600">Customer said they posted a Google review (self-reported, not verified).</p>
        )}
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">Contact</h2>
        {f.contact ? (
          <div className="text-sm">
            <p className="text-slate-500">The customer agreed to be contacted about this feedback.</p>
            {f.contact.name && <p className="mt-1">{f.contact.name}</p>}
            {f.contact.detail && <p className="font-medium">{f.contact.detail}</p>}
          </div>
        ) : (
          <p className="text-sm text-slate-600">No contact details shared.</p>
        )}
      </section>

      <section className="card">
        <form action={setStatusAction.bind(null, businessId, f.id)} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Status</span>
            <select name="status" defaultValue={f.status} className="input">
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn-secondary">
            Update status
          </button>
        </form>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">Internal notes</h2>
        <p className="text-xs text-slate-500">Only your team sees these.</p>
        {f.notes.length > 0 && (
          <ul className="flex flex-col gap-2">
            {f.notes.map((n) => (
              <li key={n.id} className="rounded-lg bg-slate-50 p-2 text-sm">
                <p className="whitespace-pre-wrap">{n.note}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {n.authorName} · {formatDate(n.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
        <form action={addNoteAction.bind(null, businessId, f.id)} className="flex flex-col gap-2">
          <textarea name="note" rows={3} maxLength={2000} required className="input" aria-label="New note" placeholder="Add a note for your team" />
          <button type="submit" className="btn-primary self-start">
            Add note
          </button>
        </form>
      </section>
    </div>
  );
}
