import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { feedbackNotes } from "@/db/schema";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { saveFeedback, startSession } from "@/server/feedback";
import { addFeedbackNote, getFeedbackDetail, listFeedback, updateFeedbackStatus } from "@/server/inbox";
import { addMember, makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

async function expectCode(p: Promise<unknown>, code: AppError["code"]) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === code);
}

async function seed() {
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const main = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const second = await createLocation(owner, b.id, { name: "Second", googleReviewUrl: "https://g.page/r/b/review" });
  const add = async (slug: string, input: Parameters<typeof saveFeedback>[2]) => {
    const { token } = await startSession(slug, { language: "en" });
    await saveFeedback(token, slug, input);
  };
  await add(main.slug, { rating: 1, tags: ["cleanliness"], comment: "Dirty TABLE near window", kind: "private", contact: { name: "Anu", contact: "98470", consent: true } });
  await add(main.slug, { rating: 5, tags: [], comment: "Lovely dosa", kind: "public" });
  await add(second.slug, { rating: 2, tags: [], comment: "Slow billing", kind: "private", contact: { name: "Ravi", contact: "x@y.z", consent: false } });
  const other = await makeUser();
  const ob = await createBusinessWithOwner(other, { name: "Other", category: "restaurant" });
  const oloc = await createLocation(other, ob.id, { name: "O", googleReviewUrl: "https://g.page/r/c/review" });
  await add(oloc.slug, { rating: 1, tags: [], comment: "Other tenant", kind: "private" });
  return { owner, b, main, second, other, ob };
}

describe("inbox", () => {
  it("lists only the business's own feedback, newest first", async () => {
    const { owner, b } = await seed();
    const r = await listFeedback(owner, b.id, {});
    expect(r.total).toBe(3);
    expect(r.items.map((i) => i.commentPreview)).toEqual(["Slow billing", "Lovely dosa", "Dirty TABLE near window"]);
    expect(r.items[2]).toMatchObject({ locationName: "Main", rating: 1, needsAttention: true, hasContact: true, kind: "private", status: "new" });
    expect(r.items[0].hasContact).toBe(false);
  });

  it("filters by rating, attention, location, kind, status and text", async () => {
    const { owner, b, second } = await seed();
    expect((await listFeedback(owner, b.id, { rating: 5 })).total).toBe(1);
    expect((await listFeedback(owner, b.id, { needsAttention: true })).total).toBe(2);
    expect((await listFeedback(owner, b.id, { locationId: second.id })).total).toBe(1);
    expect((await listFeedback(owner, b.id, { kind: "public" })).total).toBe(1);
    expect((await listFeedback(owner, b.id, { q: "table" })).items[0].rating).toBe(1);
    const first = (await listFeedback(owner, b.id, {})).items[0];
    await updateFeedbackStatus(owner, b.id, first.id, "resolved");
    expect((await listFeedback(owner, b.id, { status: "resolved" })).total).toBe(1);
  });

  it("paginates 25 per page", async () => {
    const { owner, b, main } = await seed();
    for (let i = 0; i < 26; i++) {
      const { token } = await startSession(main.slug, { language: "en" });
      await saveFeedback(token, main.slug, { rating: 4, tags: [], comment: `n${i}`, kind: "public" });
    }
    const p1 = await listFeedback(owner, b.id, {});
    const p2 = await listFeedback(owner, b.id, { page: 2 });
    expect(p1.total).toBe(29);
    expect(p1.items).toHaveLength(25);
    expect(p2.items).toHaveLength(4);
  });

  it("shows contact details only with consent, plus tag labels and notes", async () => {
    const { owner, b } = await seed();
    const items = (await listFeedback(owner, b.id, {})).items;
    const withConsent = await getFeedbackDetail(owner, b.id, items[2].id);
    expect(withConsent.contact).toEqual({ name: "Anu", detail: "98470" });
    expect(withConsent.tagLabels).toEqual([expect.stringMatching(/^Cleanliness: .+/)]);
    const without = await getFeedbackDetail(owner, b.id, items[0].id);
    expect(without.contact).toBeNull();
    await addFeedbackNote(owner, b.id, items[0].id, "  Called the manager  ");
    const d = await getFeedbackDetail(owner, b.id, items[0].id);
    expect(d.notes).toHaveLength(1);
    expect(d.notes[0]).toMatchObject({ note: "Called the manager", authorName: expect.any(String) });
  });

  it("hides other tenants' feedback and writes nothing for them", async () => {
    const { owner, other, ob, b } = await seed();
    const theirs = (await listFeedback(other, ob.id, {})).items[0].id;
    await expectCode(getFeedbackDetail(owner, b.id, theirs), "NOT_FOUND");
    await expectCode(updateFeedbackStatus(owner, b.id, theirs, "closed"), "NOT_FOUND");
    await expectCode(addFeedbackNote(owner, b.id, theirs, "hi"), "NOT_FOUND");
    await expectCode(listFeedback(owner, ob.id, {}), "NOT_FOUND");
    await expectCode(getFeedbackDetail(owner, b.id, "not-a-uuid"), "NOT_FOUND");
    expect(await db.select().from(feedbackNotes)).toHaveLength(0);
  });

  it("lets staff add notes and change status, and rejects empty notes or bad status", async () => {
    const { owner, b } = await seed();
    const staff = await makeUser();
    await addMember(staff, b.id, "staff");
    const id = (await listFeedback(staff, b.id, {})).items[0].id;
    await addFeedbackNote(staff, b.id, id, "Looking into it");
    await updateFeedbackStatus(staff, b.id, id, "in_progress");
    expect((await getFeedbackDetail(owner, b.id, id)).status).toBe("in_progress");
    await expectCode(addFeedbackNote(staff, b.id, id, "   "), "INVALID");
    await expectCode(addFeedbackNote(staff, b.id, id, "x".repeat(2001)), "INVALID");
    await expectCode(updateFeedbackStatus(staff, b.id, id, "bogus" as never), "INVALID");
  });
});
