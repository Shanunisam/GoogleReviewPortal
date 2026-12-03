import { notFound } from "next/navigation";
import { LocationForm } from "@/components/location-form";
import { requireUser } from "@/lib/session";
import { getBusinessForUser } from "@/server/businesses";
import { createLocationAction } from "../../../actions";

export default async function NewLocationPage({
  params,
  searchParams,
}: {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ first?: string }>;
}) {
  const { businessId } = await params;
  const { first } = await searchParams;
  const user = await requireUser();
  const business = await getBusinessForUser(user.id, businessId).catch(() => notFound());
  if (business.role === "staff") notFound();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-1 text-xl font-bold">{first ? "Add your first location" : "Add a location"}</h1>
      <p className="mb-6 text-sm text-slate-600">{business.name}</p>
      <LocationForm action={createLocationAction.bind(null, business.id)} submitLabel="Save location" />
    </div>
  );
}
