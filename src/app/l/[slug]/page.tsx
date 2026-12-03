import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { businesses, locations } from "@/db/schema";

export const metadata = { robots: { index: false } };

/** Placeholder: the full feedback flow is built in step 2. */
export default async function LocationLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [row] = await db
    .select({ location: locations, businessName: businesses.name })
    .from(locations)
    .innerJoin(businesses, eq(businesses.id, locations.businessId))
    .where(eq(locations.slug, slug))
    .limit(1);
  if (!row || !row.location.isActive) notFound();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4 py-12">
      <p className="text-sm text-slate-500">{row.location.name}</p>
      <h1 className="text-2xl font-bold">How was your visit to {row.businessName}?</h1>
      <p className="text-slate-600">Feedback form coming soon.</p>
    </main>
  );
}
