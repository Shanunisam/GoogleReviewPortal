import Link from "next/link";
import type { Entitlements } from "@/server/billing";

export function PlanBanner({ businessId, e }: { businessId: string; e: Entitlements }) {
  const { daysLeft } = e;
  let text: string | null = null;
  let tone = "bg-amber-50 border-amber-300 text-amber-900";
  if (e.state === "suspended") {
    text = "This business is suspended. Customers see an inactive page. Please contact BrokenLogix support.";
    tone = "bg-red-50 border-red-300 text-red-800";
  } else if (e.state === "lapsed") {
    text = "Your plan has expired. Customers can still leave feedback, but AI writing help and email alerts are off.";
    tone = "bg-red-50 border-red-300 text-red-800";
  } else if (e.state === "grace") {
    text = "Your plan has ended. Renew within a few days to keep AI writing help and email alerts.";
  } else if (daysLeft <= 3) {
    text = `Your ${e.state === "trial" ? "free trial" : "plan"} ends in ${Math.max(daysLeft, 0)} day${daysLeft === 1 ? "" : "s"}.`;
  }
  if (!text) return null;
  return (
    <div className={`mb-4 rounded-lg border px-3 py-2 text-sm ${tone}`} role="status">
      {text}{" "}
      <Link href={`/dashboard/${businessId}/plan`} className="font-semibold underline">
        See plan
      </Link>
    </div>
  );
}
