import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getBusinessForUser } from "@/server/businesses";
import { getAlertEmails } from "@/server/notify";
import { AlertForm } from "./alert-form";

export default async function SettingsPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  const user = await requireUser();
  const business = await getBusinessForUser(user.id, businessId).catch(() => notFound());
  if (business.role === "staff") notFound();
  const emails = await getAlertEmails(user.id, businessId);
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-xl font-bold">Settings</h1>
      <section className="card flex flex-col gap-3">
        <h2 className="font-semibold">Email alerts</h2>
        <p className="text-sm text-slate-600">
          We email you when a customer sends private feedback or gives 1 or 2 stars. The email only has a link to your dashboard,
          never the customer&apos;s words or contact details.
        </p>
        <AlertForm businessId={businessId} initial={emails} />
      </section>
    </div>
  );
}
