import Link from "next/link";
import { notFound } from "next/navigation";
import { LocationForm } from "@/components/location-form";
import { requireUser } from "@/lib/session";
import { getLocationForUser } from "@/server/businesses";
import { updateLocationAction } from "../../../actions";

export default async function EditLocationPage({
  params,
}: {
  params: Promise<{ businessId: string; locationId: string }>;
}) {
  const { businessId, locationId } = await params;
  const user = await requireUser();
  const loc = await getLocationForUser(user.id, locationId, ["owner", "manager"]).catch(() => notFound());
  if (loc.businessId !== businessId) notFound();
  return (
    <div className="mx-auto max-w-md">
      <Link href={`/dashboard/${businessId}`} className="text-sm text-teal-700 underline">
        ← Back
      </Link>
      <h1 className="mb-6 mt-2 text-xl font-bold">Edit {loc.name}</h1>
      <LocationForm action={updateLocationAction.bind(null, loc.id)} initial={loc} submitLabel="Save changes" />
    </div>
  );
}
