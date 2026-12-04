import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { businesses, locations, qrCodes, user } from "@/db/schema";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

describe("schema", () => {
  it("round-trips a business and its location", async () => {
    await db.insert(user).values({ id: "u1", name: "Owner", email: "o@example.com" });
    const [b] = await db
      .insert(businesses)
      .values({ name: "Cafe", slug: "cafe", category: "restaurant", createdBy: "u1" })
      .returning();
    await db.insert(locations).values({
      businessId: b.id,
      name: "Main",
      slug: "cafe-main",
      googleReviewUrl: "https://g.page/r/abc/review",
    });
    const rows = await db.select().from(locations).where(eq(locations.businessId, b.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].isActive).toBe(true);
  });

  it("rejects a duplicate qr code", async () => {
    await db.insert(qrCodes).values({ code: "ABCD2345" });
    await expect(db.insert(qrCodes).values({ code: "ABCD2345" })).rejects.toThrow();
  });

  it("defaults a new qr code to unassigned", async () => {
    const [q] = await db.insert(qrCodes).values({ code: "WXYZ6789" }).returning();
    expect(q.status).toBe("unassigned");
    expect(q.businessId).toBeNull();
  });
});

describe("feedback schema", () => {
  it("allows only one feedback response per session", async () => {
    const { feedbackSessions, feedbackResponses } = await import("@/db/schema");
    await db.insert(user).values({ id: "u2", name: "O", email: "o2@example.com" });
    const [b] = await db.insert(businesses).values({ name: "B", slug: "b", category: "retail", createdBy: "u2" }).returning();
    const [l] = await db
      .insert(locations)
      .values({ businessId: b.id, name: "L", slug: "b-l", googleReviewUrl: "https://g.page/r/x/review" })
      .returning();
    const [s] = await db
      .insert(feedbackSessions)
      .values({ businessId: b.id, locationId: l.id, tokenHash: "h1", language: "en" })
      .returning();
    const row = { businessId: b.id, locationId: l.id, sessionId: s.id, rating: 4, tags: ["cleanliness"], comment: "ok", kind: "private" as const };
    const [r] = await db.insert(feedbackResponses).values(row).returning();
    expect(r.status).toBe("new");
    expect(r.contactConsent).toBe(false);
    await expect(db.insert(feedbackResponses).values(row)).rejects.toThrow();
  });
});
