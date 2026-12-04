import Link from "next/link";
import { formatDate } from "@/components/dashboard/format";
import { requireUser } from "@/lib/session";
import { PLANS } from "@/lib/plans";
import { listTenants } from "@/server/admin";

const STATE_STYLE = {
  trial: "bg-sky-100 text-sky-800",
  active: "bg-teal-100 text-teal-800",
  grace: "bg-amber-100 text-amber-900",
  lapsed: "bg-red-100 text-red-800",
  suspended: "bg-slate-800 text-white",
} as const;

export default async function AdminHome() {
  const user = await requireUser();
  const tenants = await listTenants(user.id);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Businesses</h1>
      {tenants.length === 0 ? (
        <p className="card text-sm text-slate-600">No businesses yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Business</th>
                <th>Plan</th>
                <th>Until</th>
                <th className="text-right">Locations</th>
                <th className="text-right">Scans 30d</th>
                <th className="text-right">Feedback 30d</th>
                <th className="text-right">Drafts 30d</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <tr key={t.id} className="border-t border-slate-200">
                  <td className="py-2">
                    <Link href={`/admin/businesses/${t.id}`} className="font-medium text-teal-700 underline">
                      {t.name}
                    </Link>
                    <div className="text-xs text-slate-500">{t.ownerEmail}</div>
                  </td>
                  <td>
                    {PLANS[t.plan].name}{" "}
                    <span className={`rounded px-1.5 py-0.5 text-xs ${STATE_STYLE[t.suspended ? "suspended" : t.state]}`}>
                      {t.suspended ? "suspended" : t.state}
                    </span>
                  </td>
                  <td className="text-slate-600">{formatDate(t.periodEnd)}</td>
                  <td className="text-right">{t.locations}</td>
                  <td className="text-right">{t.scans30d}</td>
                  <td className="text-right">{t.feedback30d}</td>
                  <td className="text-right">{t.drafts30d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
