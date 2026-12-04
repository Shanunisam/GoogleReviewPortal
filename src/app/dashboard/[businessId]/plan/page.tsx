import { notFound } from "next/navigation";
import { formatDate } from "@/components/dashboard/format";
import { requireUser } from "@/lib/session";
import { PLANS } from "@/lib/plans";
import { getPlanForUser } from "@/server/billing";

const STATE = {
  trial: "Free trial",
  active: "Active",
  grace: "Ended, in grace period",
  lapsed: "Expired",
  suspended: "Suspended",
} as const;

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default async function PlanPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  const user = await requireUser();
  const { entitlements: e, payments, locationCount } = await getPlanForUser(user.id, businessId).catch(() => notFound());
  const current = PLANS[e.plan];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-xl font-bold">Plan</h1>
      <section className="card flex flex-col gap-1">
        <p className="text-sm text-slate-500">{STATE[e.state]}</p>
        <p className="text-lg font-semibold">
          {e.state === "trial" ? `Free trial (${current.name} features)` : current.name}
        </p>
        <p className="text-sm">
          {e.state === "trial" ? "Trial ends" : "Paid until"} {formatDate(e.periodEnd)}
        </p>
        <p className="text-sm text-slate-600">
          Locations: {locationCount} of {e.maxLocations} · AI writing help: {e.aiDrafts ? "on" : "off"} · Email alerts:{" "}
          {e.emailAlerts ? "on" : "off"}
        </p>
      </section>

      <section className="grid gap-2 sm:grid-cols-3">
        {Object.entries(PLANS).map(([code, p]) => (
          <div key={code} className={`card ${code === e.plan && e.state !== "trial" ? "border-teal-600" : ""}`}>
            <p className="font-semibold">{p.name}</p>
            <p className="text-xl font-bold">
              {inr(p.priceInr)}
              <span className="text-sm font-normal text-slate-500">/month</span>
            </p>
            <ul className="mt-2 text-sm text-slate-600">
              <li>
                {p.maxLocations} location{p.maxLocations > 1 ? "s" : ""}
              </li>
              <li>QR codes, feedback inbox, analytics</li>
              <li>{p.aiDrafts ? "AI review writing help" : "Customers write their own reviews"}</li>
              <li>{p.emailAlerts ? "Email alerts" : "No email alerts"}</li>
            </ul>
          </div>
        ))}
      </section>
      <p className="text-sm text-slate-600">
        To start or renew a plan, pay BrokenLogix by UPI or bank transfer and send the reference. Your plan is updated the same day.
      </p>

      {payments.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold">Payments</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {PLANS[p.plan].name}, {p.months} month{p.months > 1 ? "s" : ""}
                </span>
                <span>{inr(p.amountInr)}</span>
                <span className="text-slate-500">{formatDate(p.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
