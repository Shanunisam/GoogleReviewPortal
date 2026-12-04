import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedbackFlow } from "@/components/feedback/feedback-flow";
import { getPublicLocation } from "@/lib/public-location";
import { tagsFor } from "@/lib/tags";
import { helperMode } from "@/server/draft-generator";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const loc = await getPublicLocation(slug);
  return { title: loc ? `${loc.businessName} – feedback` : "Feedback", robots: { index: false } };
}

export default async function LocationLandingPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ qr?: string; lang?: string }>;
}) {
  const { slug } = await params;
  const { qr, lang } = await searchParams;
  const loc = await getPublicLocation(slug);
  if (!loc) notFound();
  // Only public display data crosses to the browser; internal ids stay on the server.
  return (
    <FeedbackFlow
      slug={loc.slug}
      businessName={loc.businessName}
      locationName={loc.locationName}
      googleReviewUrl={loc.googleReviewUrl}
      tags={tagsFor(loc.category)}
      qr={qr ?? null}
      initialLang={lang === "ml" ? "ml" : "en"}
      helper={helperMode()}
    />
  );
}
