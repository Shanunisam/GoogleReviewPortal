import Link from "next/link";
import { notFound } from "next/navigation";
import { categoryLabel } from "@/lib/categories";
import { requireUser } from "@/lib/session";
import { getBusinessForUser, listLocations } from "@/server/businesses";
import { listFeedback } from "@/server/inbox";
import { AppError } from "@/server/errors";

export default async function BusinessPage({ params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  const user = await requireUser();
  const business = await getBusinessForUser(user.id, businessId).catch((e) => {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const [locs, attention, recent] = await Promise.all([
    listLocations(user.id, businessId),
    listFeedback(user.id, businessId, { needsAttention: true, status: "new" }),
    listFeedback(user.id, businessId, {}),
  ]);
  const canEdit = business.role !== "staff";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">{business.name}</h1>
        <p className="text-sm text-slate-500">{categoryLabel(business.category)}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`/dashboard/${business.id}/inbox?attention=1&status=new`}
          className={`card hover:border-teal-600 ${attention.total ? "border-red-300 bg-red-50" : ""}`}
        >
          <p className="text-3xl font-bold">{attention.total}</p>
          <p className="text-sm text-slate-600">New items needing attention</p>
        </Link>
        <Link href={`/dashboard/${business.id}/inbox`} className="card hover:border-teal-600">
          <p className="text-3xl font-bold">{recent.total}</p>
          <p className="text-sm text-slate-600">Feedback received in total</p>
        </Link>
      </div>
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Locations</h2>
          {canEdit && (
            <Link href={`/dashboard/${business.id}/locations/new`} className="btn-secondary">
              Add location
            </Link>
          )}
        </div>
        {locs.length === 0 ? (
          <p className="card text-sm text-slate-600">No locations yet. Add one to get a QR code working.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {locs.map((l) => (
              <li key={l.id} className="card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">
                    {l.name} {!l.isActive && <span className="text-xs text-slate-500">(paused)</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500">{l.googleReviewUrl}</p>
                </div>
                {canEdit && (
                  <Link href={`/dashboard/${business.id}/locations/${l.id}`} className="text-sm text-teal-700 underline">
                    Edit
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
