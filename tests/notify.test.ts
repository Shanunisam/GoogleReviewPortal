import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { feedbackResponses, notifications, user } from "@/db/schema";
import type { EmailMessage, EmailSender } from "@/lib/email";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";
import { saveFeedback, startSession } from "@/server/feedback";
import { getAlertEmails, notifyNewFeedback, setAlertEmails } from "@/server/notify";
import { addMember, makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

function fakeSender(fail = false) {
  const sent: EmailMessage[] = [];
  const sender: EmailSender = {
    async send(m) {
      if (fail) throw new Error("smtp down");
      sent.push(m);
    },
  };
  return { sender, sent };
}

async function setup() {
  const owner = await makeUser();
  const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
  const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
  const submit = async (rating: number, kind: "private" | "public") => {
    const { token } = await startSession(loc.slug, { language: "en" });
    await saveFeedback(token, loc.slug, {
      rating,
      tags: [],
      comment: "SECRET COMMENT TEXT",
      kind,
      contact: { name: "Anu", contact: "9847012345", consent: true },
    });
    const [r] = await db.select({ id: feedbackResponses.id }).from(feedbackResponses).orderBy(feedbackResponses.createdAt);
    const all = await db.select({ id: feedbackResponses.id, createdAt: feedbackResponses.createdAt }).from(feedbackResponses);
    return all.sort((a, b) => +b.createdAt - +a.createdAt)[0]?.id ?? r.id;
  };
  const [o] = await db.select({ email: user.email }).from(user).where(eq(user.id, owner));
  return { owner, b, submit, ownerEmail: o.email };
}

describe("email alerts", () => {
  it("emails the owner by default with a dashboard link and no customer text or contact", async () => {
    const { b, submit, ownerEmail } = await setup();
    const id = await submit(4, "private");
    const { sender, sent } = fakeSender();
    await notifyNewFeedback(id, sender);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(ownerEmail);
    expect(sent[0].subject).toBe("New feedback for Cafe (4★)");
    const body = sent[0].text + sent[0].html;
    expect(body).toContain(`/dashboard/${b.id}/inbox/${id}`);
    expect(body).toContain("Main");
    expect(body).not.toContain("SECRET COMMENT TEXT");
    expect(body).not.toContain("9847012345");
    expect(body).not.toContain("Anu");
    const rows = await db.select().from(notifications);
    expect(rows).toMatchObject([{ status: "sent", recipient: ownerEmail, feedbackResponseId: id }]);
  });

  it("uses configured recipients and marks low ratings as needing attention", async () => {
    const { owner, b, submit } = await setup();
    await setAlertEmails(owner, b.id, ["a@x.in", " B@X.in ", "a@x.in"]);
    expect(await getAlertEmails(owner, b.id)).toEqual(["a@x.in", "b@x.in"]);
    const id = await submit(2, "public");
    const { sender, sent } = fakeSender();
    await notifyNewFeedback(id, sender);
    expect(sent.map((m) => m.to)).toEqual(["a@x.in", "b@x.in"]);
    expect(sent[0].subject).toBe("Needs attention: new feedback for Cafe (2★)");
  });

  it("records failures and skips without throwing, and sends only once per feedback", async () => {
    const { submit } = await setup();
    const id1 = await submit(5, "private");
    await notifyNewFeedback(id1, fakeSender(true).sender);
    expect((await db.select().from(notifications))[0]).toMatchObject({ status: "failed", error: "smtp down" });
    const again = fakeSender();
    await notifyNewFeedback(id1, again.sender);
    expect(again.sent).toHaveLength(0);
    const id2 = await submit(5, "private");
    await notifyNewFeedback(id2, null);
    const rows = await db.select().from(notifications).where(eq(notifications.feedbackResponseId, id2));
    expect(rows).toMatchObject([{ status: "skipped" }]);
  });

  it("only owners and managers set recipients, with valid emails, at most 5", async () => {
    const { b, owner } = await setup();
    const staff = await makeUser();
    await addMember(staff, b.id, "staff");
    await expect(setAlertEmails(staff, b.id, ["a@x.in"])).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === "FORBIDDEN");
    await expect(setAlertEmails(owner, b.id, ["not-an-email"])).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === "INVALID");
    await expect(setAlertEmails(owner, b.id, ["1@x.in", "2@x.in", "3@x.in", "4@x.in", "5@x.in", "6@x.in"])).rejects.toSatisfy(
      (e: unknown) => e instanceof AppError && e.code === "INVALID",
    );
    await setAlertEmails(owner, b.id, []);
    expect(await getAlertEmails(owner, b.id)).toEqual([]);
  });
});

describe("when saving feedback triggers an alert", () => {
  it("alerts on the first private submit and on a new low rating, never on repeats", async () => {
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
    const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
    const s1 = (await startSession(loc.slug, { language: "en" })).token;
    const priv = { rating: 4, tags: [], comment: "", kind: "private" as const };
    expect((await saveFeedback(s1, loc.slug, priv)).shouldNotify).toBe(true);
    expect((await saveFeedback(s1, loc.slug, priv)).shouldNotify).toBe(false);
    const s2 = (await startSession(loc.slug, { language: "en" })).token;
    expect((await saveFeedback(s2, loc.slug, { ...priv, rating: 5, kind: "public" })).shouldNotify).toBe(false);
    const s3 = (await startSession(loc.slug, { language: "en" })).token;
    expect((await saveFeedback(s3, loc.slug, { ...priv, rating: 1, kind: "public" })).shouldNotify).toBe(true);
    expect((await saveFeedback(s3, loc.slug, { ...priv, rating: 1, kind: "public" })).shouldNotify).toBe(false);
  });
});
