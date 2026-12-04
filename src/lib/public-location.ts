import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { businesses, locations } from "@/db/schema";

export type PublicLocation = {
  locationId: string;
  businessId: string;
  businessName: string;
  locationName: string;
  category: string;
  googleReviewUrl: string;
  slug: string;
};

/** Server-only lookup; callers must not send locationId/businessId to the browser. */
export async function getPublicLocation(slug: string): Promise<PublicLocation | null> {
  if (!slug || slug.length > 100) return null;
  const [row] = await db
    .select({
      locationId: locations.id,
      businessId: businesses.id,
      businessName: businesses.name,
      locationName: locations.name,
      category: businesses.category,
      googleReviewUrl: locations.googleReviewUrl,
      slug: locations.slug,
    })
    .from(locations)
    .innerJoin(businesses, eq(businesses.id, locations.businessId))
    .where(and(eq(locations.slug, slug), eq(locations.isActive, true), isNull(businesses.suspendedAt)))
    .limit(1);
  return row ?? null;
}
