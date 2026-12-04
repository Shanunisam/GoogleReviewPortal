import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate } from "@/components/dashboard/format";
import { requireUser } from "@/lib/session";
import { PLANS } from "@/lib/plans";
import { getTenantDetail } from "@/server/admin";
import { recordPaymentAction, setSuspendedAction } from "../../actions";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default async function AdminBusinessPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { businessId } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const { tenant: t, payments, audit } = await getTenantDetail(user.id, businessId).catch(() => notFound());
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <Link href="/admin" className="text-sm text-teal-700 underline">
        ← Businesses
      </Link>
      <h1 className="text-xl font-bold">{t.name}</h1>
      {sp.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {sp.error}
        </p>
      )}
      {sp.paid && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Payment recorded.</p>}
      {sp.suspended && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Business suspended.</p>}
      {sp.restored && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Business restored.</p>}

      <section className="card text-sm">
        <p>Owner: {t.ownerEmail ?? "—"}</p>
        <p>
          Plan: {PLANS[t.plan].name} ({t.suspended ? "suspended" : t.state}) until {formatDate(t.periodEnd)}
        </p>
        <p className="text-slate-600">
          {t.locations} locations · last 30 days: {t.scans30d} scans, {t.feedback30d} feedback, {t.drafts30d} AI drafts
        </p>
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">Record a payment</h2>
        <form action={recordPaymentAction.bind(null, t.id)} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="flex flex-col gap-1 text-sm">
            Plan
            <select name="plan" defaultValue={t.plan} className="input">
              {Object.entries(PLANS).map(([k, p]) => (
                <option key={k} value={k}>
                  {p.name} ({inr(p.priceInr)})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Months
            <input name="months" type="number" min={1} max={12} defaultValue={1} required className="input" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Amount (₹)
            <input name="amountInr" type="number" min={0} required className="input" />
          </label>
          <label className="col-span-2 flex flex-col gap-1 text-sm sm:col-span-1">
            Reference
            <input name="note" maxLength={500} placeholder="UPI ref, invoice no." className="input" />
          </label>
          <button type="submit" className="btn-primary col-span-2 self-start sm:col-span-4 sm:justify-self-start">
            Record payment
          </button>
        </form>
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">{t.suspended ? "Restore business" : "Suspend business"}</h2>
        <p className="mb-2 text-sm text-slate-600">
          {t.suspended
            ? "Restoring turns the customer pages and QR codes back on."
            : "Suspending shows customers an inactive page for every location and QR code. The owner can still sign in."}
        </p>
        <form action={setSuspendedAction.bind(null, t.id, !t.suspended)} className="flex flex-wrap gap-2">
          <input name="reason" required maxLength={500} placeholder="Reason (kept in the audit log)" className="input flex-1" />
          <button type="submit" className={t.suspended ? "btn-primary" : "btn-secondary border-red-300 text-red-700"}>
            {t.suspended ? "Restore" : "Suspend"}
          </button>
        </form>
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">Payments</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-slate-600">None recorded.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap gap-x-4">
                <span>{formatDate(p.createdAt)}</span>
                <span>
                  {PLANS[p.plan].name} × {p.months}
                </span>
                <span>{inr(p.amountInr)}</span>
                <span className="text-slate-500">{p.note}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="mb-2 font-semibold">Admin activity</h2>
        {audit.length === 0 ? (
          <p className="text-sm text-slate-600">No admin actions yet.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {audit.map((a) => (
              <li key={a.id} className="flex flex-wrap gap-x-3">
                <span className="text-slate-500">{formatDate(a.createdAt)}</span>
                <span className="font-medium">{a.action.replace(/_/g, " ")}</span>
                <span className="text-slate-500">{a.adminEmail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
