import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { businesses, locations, memberships, subscriptions, type Business, type Location, type Role } from "@/db/schema";
import { PLANS, TRIAL_PLAN } from "@/lib/plans";
import { getEntitlements, trialEnd } from "./billing";
import { validateGoogleReviewUrl } from "@/lib/google-review-url";
import { slugify, withSuffix } from "@/lib/slug";
import { forbidden, invalid, notFound } from "./errors";

const uuid = z.string().uuid();
const MANAGERS: Role[] = ["owner", "manager"];

/** Returns the caller's role in the business, or throws NOT_FOUND. */
export async function requireMembership(userId: string, businessId: string, allowed?: Role[]): Promise<Role> {
  if (!uuid.safeParse(businessId).success) throw notFound("Business not found");
  const [m] = await db
    .select({ role: memberships.role })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.businessId, businessId)))
    .limit(1);
  if (!m) throw notFound("Business not found");
  if (allowed && !allowed.includes(m.role)) throw forbidden();
  return m.role;
}

async function uniqueSlug(table: typeof businesses | typeof locations, base: string): Promise<string> {
  let slug = base;
  for (let i = 0; i < 5; i++) {
    const [hit] = await db.select({ id: table.id }).from(table).where(eq(table.slug, slug)).limit(1);
    if (!hit) return slug;
    slug = withSuffix(base);
  }
  return withSuffix(base);
}

const businessInput = z.object({
  name: z.string().trim().min(1, "Business name is required").max(120),
  category: z.string().trim().min(2).max(60),
});

export async function createBusinessWithOwner(
  userId: string,
  input: { name: string; category: string },
): Promise<Business> {
  const parsed = businessInput.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0].message);
  const slug = await uniqueSlug(businesses, slugify(parsed.data.name));
  return db.transaction(async (tx) => {
    const [b] = await tx
      .insert(businesses)
      .values({ ...parsed.data, slug, createdBy: userId })
      .returning();
    await tx.insert(memberships).values({ userId, businessId: b.id, role: "owner" });
    await tx.insert(subscriptions).values({ businessId: b.id, plan: TRIAL_PLAN, status: "trial", periodEnd: trialEnd() });
    return b;
  });
}

export async function listBusinessesForUser(userId: string): Promise<(Business & { role: Role })[]> {
  const rows = await db
    .select({ business: businesses, role: memberships.role })
    .from(memberships)
    .innerJoin(businesses, eq(businesses.id, memberships.businessId))
    .where(eq(memberships.userId, userId))
    .orderBy(businesses.createdAt);
  return rows.map((r) => ({ ...r.business, role: r.role }));
}

export async function getBusinessForUser(userId: string, businessId: string): Promise<Business & { role: Role }> {
  const role = await requireMembership(userId, businessId);
  const [b] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!b) throw notFound("Business not found");
  return { ...b, role };
}

const locationInput = z.object({
  name: z.string().trim().min(1, "Location name is required").max(120),
  address: z.string().trim().max(500).optional(),
  googleReviewUrl: z.string(),
});

function checkReviewUrl(raw: string): string {
  const r = validateGoogleReviewUrl(raw);
  if (!r.ok) throw invalid(r.error);
  return r.url;
}

export async function createLocation(
  userId: string,
  businessId: string,
  input: { name: string; address?: string; googleReviewUrl: string },
): Promise<Location> {
  await requireMembership(userId, businessId, MANAGERS);
  const parsed = locationInput.safeParse(input);
  if (!parsed.success) throw invalid(parsed.error.issues[0].message);
  const googleReviewUrl = checkReviewUrl(parsed.data.googleReviewUrl);
  const ent = await getEntitlements(businessId);
  const [b] = await db.select({ slug: businesses.slug }).from(businesses).where(eq(businesses.id, businessId));
  const slug = await uniqueSlug(locations, slugify(`${b.slug}-${parsed.data.name}`, 90));
  // Lock the business row so concurrent adds can't both pass the plan's location limit.
  const loc = await db.transaction(async (tx) => {
    await tx.select({ id: businesses.id }).from(businesses).where(eq(businesses.id, businessId)).for("update");
    const existing = await tx.$count(locations, eq(locations.businessId, businessId));
    if (existing >= ent.maxLocations) {
      throw invalid(
        `Your ${PLANS[ent.plan].name} plan includes ${ent.maxLocations} location${ent.maxLocations === 1 ? "" : "s"}. Upgrade to add more.`,
      );
    }
    const [created] = await tx
      .insert(locations)
      .values({ businessId, name: parsed.data.name, address: parsed.data.address || null, googleReviewUrl, slug })
      .returning();
    return created;
  });
  return loc;
}

export async function listLocations(userId: string, businessId: string): Promise<Location[]> {
  await requireMembership(userId, businessId);
  return db.select().from(locations).where(eq(locations.businessId, businessId)).orderBy(locations.createdAt);
}

/** Loads a location the caller can see; NOT_FOUND otherwise. */
export async function getLocationForUser(
  userId: string,
  locationId: string,
  allowed?: Role[],
): Promise<Location> {
  if (!uuid.safeParse(locationId).success) throw notFound("Location not found");
  const [loc] = await db.select().from(locations).where(eq(locations.id, locationId)).limit(1);
  if (!loc) throw notFound("Location not found");
  try {
    await requireMembership(userId, loc.businessId, allowed);
  } catch (e) {
    if (e instanceof Error && (e as { code?: string }).code === "NOT_FOUND") throw notFound("Location not found");
    throw e;
  }
  return loc;
}

export async function updateLocation(
  userId: string,
  locationId: string,
  patch: { name?: string; address?: string | null; googleReviewUrl?: string; isActive?: boolean },
): Promise<Location> {
  await getLocationForUser(userId, locationId, MANAGERS);
  const values: Partial<typeof locations.$inferInsert> = {};
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw invalid("Location name is required");
    values.name = name.slice(0, 120);
  }
  if (patch.address !== undefined) values.address = patch.address?.trim() || null;
  if (patch.googleReviewUrl !== undefined) values.googleReviewUrl = checkReviewUrl(patch.googleReviewUrl);
  if (patch.isActive !== undefined) values.isActive = patch.isActive;
  const [loc] = await db.update(locations).set(values).where(eq(locations.id, locationId)).returning();
  return loc;
}
