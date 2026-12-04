import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { businesses, feedbackResponses, locations, memberships, notifications, user } from "@/db/schema";
import { env } from "@/env";
import { emailSender, type EmailMessage, type EmailSender } from "@/lib/email";
import { getEntitlements } from "./billing";
import { requireMembership } from "./businesses";
import { invalid } from "./errors";

const MAX_RECIPIENTS = 5;
const emailSchema = z.string().email();

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function getAlertEmails(userId: string, businessId: string): Promise<string[]> {
  await requireMembership(userId, businessId);
  const [b] = await db.select({ e: businesses.alertEmails }).from(businesses).where(eq(businesses.id, businessId));
  return b.e;
}

export async function setAlertEmails(userId: string, businessId: string, emails: string[]): Promise<void> {
  await requireMembership(userId, businessId, ["owner", "manager"]);
  const clean = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  if (clean.length > MAX_RECIPIENTS) throw invalid(`Add at most ${MAX_RECIPIENTS} email addresses.`);
  const bad = clean.find((e) => !emailSchema.safeParse(e).success);
  if (bad) throw invalid(`"${bad}" is not a valid email address.`);
  await db.update(businesses).set({ alertEmails: clean }).where(eq(businesses.id, businessId));
}

async function recipientsFor(businessId: string, configured: string[]): Promise<string[]> {
  if (configured.length) return configured;
  const owners = await db
    .select({ email: user.email })
    .from(memberships)
    .innerJoin(user, eq(user.id, memberships.userId))
    .where(and(eq(memberships.businessId, businessId), eq(memberships.role, "owner")));
  return owners.map((o) => o.email);
}

/**
 * Alerts the business about one feedback response. Never throws: a failed or unconfigured
 * email is recorded in `notifications` and the customer's submission is unaffected.
 * The email carries no comment text or contact details, only a link to the dashboard.
 */
export async function notifyNewFeedback(responseId: string, sender: EmailSender | null = emailSender()): Promise<void> {
  try {
    const [already] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(eq(notifications.feedbackResponseId, responseId))
      .limit(1);
    if (already) return;

    const [r] = await db
      .select({
        businessId: feedbackResponses.businessId,
        rating: feedbackResponses.rating,
        kind: feedbackResponses.kind,
        locationName: locations.name,
        businessName: businesses.name,
        alertEmails: businesses.alertEmails,
      })
      .from(feedbackResponses)
      .innerJoin(locations, eq(locations.id, feedbackResponses.locationId))
      .innerJoin(businesses, eq(businesses.id, feedbackResponses.businessId))
      .where(eq(feedbackResponses.id, responseId))
      .limit(1);
    if (!r) return;
    if (!(await getEntitlements(r.businessId)).emailAlerts) return;

    const to = await recipientsFor(r.businessId, r.alertEmails);
    const link = `${env().APP_URL}/dashboard/${r.businessId}/inbox/${responseId}`;
    const urgent = r.rating <= 2;
    const subject = `${urgent ? "Needs attention: new" : "New"} feedback for ${r.businessName} (${r.rating}★)`;
    const kind = r.kind === "private" ? "private feedback" : "feedback (customer chose the Google review option)";
    const text = `${r.locationName} received ${kind} rated ${r.rating} out of 5.\n\nOpen it in your dashboard:\n${link}\n`;
    const html = `<p>${escapeHtml(r.locationName)} received ${escapeHtml(kind)} rated <strong>${r.rating} out of 5</strong>.</p><p><a href="${escapeHtml(link)}">Open it in your dashboard</a></p>`;

    for (const recipient of to) {
      try {
        // Claim (response, recipient) first; a racing call for the same feedback gets nothing back and stops.
        const [claim] = await db
          .insert(notifications)
          .values({ businessId: r.businessId, feedbackResponseId: responseId, recipient, status: "skipped" })
          .onConflictDoNothing()
          .returning({ id: notifications.id });
        if (!claim || !sender) continue;
        const msg: EmailMessage = { to: recipient, subject, text, html };
        try {
          await sender.send(msg);
          await db.update(notifications).set({ status: "sent", sentAt: new Date() }).where(eq(notifications.id, claim.id));
        } catch (e) {
          const error = e instanceof Error ? e.message.slice(0, 500) : "send failed";
          await db.update(notifications).set({ status: "failed", error }).where(eq(notifications.id, claim.id));
        }
      } catch (e) {
        console.error("alert to one recipient failed", e);
      }
    }
  } catch (e) {
    console.error("notifyNewFeedback failed", e);
  }
}
