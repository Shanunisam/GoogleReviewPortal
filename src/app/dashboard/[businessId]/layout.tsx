import { notFound } from "next/navigation";
import { BusinessNav } from "@/components/dashboard/business-nav";
import { requireUser } from "@/lib/session";
import { PlanBanner } from "@/components/plan-banner";
import { getEntitlements } from "@/server/billing";
import { getBusinessForUser } from "@/server/businesses";

export default async function BusinessLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const user = await requireUser();
  const business = await getBusinessForUser(user.id, businessId).catch(() => notFound());
  const entitlements = await getEntitlements(businessId);
  return (
    <>
      <p className="mb-2 text-sm font-semibold text-slate-500">{business.name}</p>
      <BusinessNav businessId={businessId} isManager={business.role !== "staff"} />
      <PlanBanner businessId={businessId} e={entitlements} />
      {children}
    </>
  );
}
