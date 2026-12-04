import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { qrUrl } from "@/lib/qr-code";
import { getBusinessForUser, listLocations } from "@/server/businesses";
import { listQrCodes } from "@/server/qr";
import { assignQrAction, setQrStatusAction } from "./actions";

const STATUS = { unassigned: "Not set up", active: "Active", paused: "Paused", retired: "Retired" } as const;

export default async function QrPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { businessId } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const business = await getBusinessForUser(user.id, businessId).catch(() => notFound());
  const canEdit = business.role !== "staff";
  const [codes, locs] = await Promise.all([listQrCodes(user.id, businessId), listLocations(user.id, businessId)]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">QR codes</h1>
      <p className="text-sm text-slate-600">
        Every code can be pointed at a location or any https link, and changed at any time without reprinting.
      </p>
      {sp.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {sp.error}
        </p>
      )}
      {sp.saved && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Saved.</p>}
      {codes.length === 0 ? (
        <p className="card text-sm text-slate-600">
          You don&apos;t have QR codes yet. When BrokenLogix sends you a QR stand, its codes appear here ready to set up.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {codes.map((q) => (
            <li key={q.id} className="card flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold tracking-widest">{q.code}</span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{STATUS[q.status]}</span>
                <span className="text-xs text-slate-500">{q.scanCount} scans</span>
                <span className="ml-auto flex gap-3 text-sm">
                  <a href={`/api/qr/${q.code}?format=png`} className="text-teal-700 underline">
                    PNG
                  </a>
                  <a href={`/api/qr/${q.code}?format=svg`} className="text-teal-700 underline">
                    SVG
                  </a>
                </span>
              </div>
              <p className="text-sm">
                {q.locationName ? (
                  <>Opens the feedback page for <strong>{q.locationName}</strong></>
                ) : q.targetUrl ? (
                  <>
                    Opens <span className="break-all">{q.targetUrl}</span>
                  </>
                ) : (
                  <span className="text-slate-500">Not pointed anywhere yet</span>
                )}
              </p>
              <p className="break-all text-xs text-slate-500">{qrUrl(q.code)}</p>
              {canEdit && q.status !== "retired" && (
                <div className="flex flex-wrap items-end gap-2">
                  <form action={assignQrAction.bind(null, businessId, q.code)} className="flex flex-wrap items-end gap-2">
                    <select
                      name="target"
                      className="input"
                      aria-label={`Where ${q.code} goes`}
                      defaultValue={q.locationId ?? (q.targetUrl ? "link" : (locs[0]?.id ?? "link"))}
                    >
                      {locs.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} feedback page
                        </option>
                      ))}
                      <option value="link">Another link…</option>
                    </select>
                    <input
                      name="url"
                      type="url"
                      placeholder="https://… (for Another link)"
                      defaultValue={q.targetUrl ?? ""}
                      className="input"
                      aria-label={`Link for ${q.code}`}
                    />
                    <button type="submit" className="btn-primary">
                      {q.status === "unassigned" ? "Set up" : "Save"}
                    </button>
                  </form>
                  {q.status === "active" && (
                    <form action={setQrStatusAction.bind(null, businessId, q.code, "paused")}>
                      <button type="submit" className="btn-secondary">
                        Pause
                      </button>
                    </form>
                  )}
                  {q.status === "paused" && (
                    <form action={setQrStatusAction.bind(null, businessId, q.code, "active")}>
                      <button type="submit" className="btn-secondary">
                        Turn on
                      </button>
                    </form>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
