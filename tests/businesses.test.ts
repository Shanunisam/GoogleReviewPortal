import { beforeEach, describe, expect, it } from "vitest";
import {
  createBusinessWithOwner,
  createLocation,
  getBusinessForUser,
  listBusinessesForUser,
  listLocations,
  updateLocation,
} from "@/server/businesses";
import { AppError } from "@/server/errors";
import { addMember, makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

const goodUrl = "https://g.page/r/abc/review";

async function expectCode(p: Promise<unknown>, code: AppError["code"]) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

describe("businesses and locations", () => {
  it("owner creates a business and a location", async () => {
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Kochi Café", category: "restaurant" });
    expect(b.slug).toMatch(/^kochi-caf/);
    const loc = await createLocation(owner, b.id, { name: "MG Road", googleReviewUrl: goodUrl });
    expect(loc.businessId).toBe(b.id);
    expect(await listBusinessesForUser(owner)).toHaveLength(1);
    expect(await listLocations(owner, b.id)).toHaveLength(1);
  });

  it("gives two businesses with the same name different slugs", async () => {
    const owner = await makeUser();
    const a = await createBusinessWithOwner(owner, { name: "Spice", category: "restaurant" });
    const b = await createBusinessWithOwner(owner, { name: "Spice", category: "restaurant" });
    expect(a.slug).not.toBe(b.slug);
  });

  it("hides another tenant's business, locations and updates", async () => {
    const ownerA = await makeUser();
    const ownerB = await makeUser();
    const a = await createBusinessWithOwner(ownerA, { name: "A", category: "salon" });
    const locA = await createLocation(ownerA, a.id, { name: "A1", googleReviewUrl: goodUrl });

    await expectCode(getBusinessForUser(ownerB, a.id), "NOT_FOUND");
    await expectCode(listLocations(ownerB, a.id), "NOT_FOUND");
    await expectCode(createLocation(ownerB, a.id, { name: "x", googleReviewUrl: goodUrl }), "NOT_FOUND");
    await expectCode(updateLocation(ownerB, locA.id, { name: "hacked" }), "NOT_FOUND");
    expect(await listBusinessesForUser(ownerB)).toHaveLength(0);
  });

  it("treats a malformed id as not found", async () => {
    const owner = await makeUser();
    await expectCode(getBusinessForUser(owner, "not-a-uuid"), "NOT_FOUND");
  });

  it("forbids staff from creating locations", async () => {
    const owner = await makeUser();
    const staff = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "B", category: "retail" });
    await addMember(staff, b.id, "staff");
    await expectCode(createLocation(staff, b.id, { name: "x", googleReviewUrl: goodUrl }), "FORBIDDEN");
  });

  it("rejects an invalid review URL", async () => {
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "C", category: "retail" });
    await expectCode(createLocation(owner, b.id, { name: "x", googleReviewUrl: "http://evil.com" }), "INVALID");
  });

  it("updates a location's review URL after validating it", async () => {
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "D", category: "retail" });
    const loc = await createLocation(owner, b.id, { name: "x", googleReviewUrl: goodUrl });
    await expectCode(updateLocation(owner, loc.id, { googleReviewUrl: "nope" }), "INVALID");
    const updated = await updateLocation(owner, loc.id, { googleReviewUrl: "ChIJN1t_tDeuEmsRUsoyG83frY4" });
    expect(updated.googleReviewUrl).toContain("placeid=ChIJN1t_tDeuEmsRUsoyG83frY4");
  });
});
