"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { notifyNewFeedback } from "@/server/notify";
import { AppError } from "@/server/errors";
import { recordEvent, saveFeedback, startSession, type FeedbackInput, type PublicEvent } from "@/server/feedback";
import { createDraft, type DraftInput, type DraftOutcome } from "@/server/review-draft";

type Result<T> = ({ ok: true } & T) | { ok: false; error: string; expired?: boolean };

function fail(e: unknown): { ok: false; error: string; expired?: boolean } {
  if (e instanceof AppError) return { ok: false, error: e.message, expired: e.code === "NOT_FOUND" };
  console.error(e);
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function startSessionAction(
  slug: string,
  qr: string | null,
  language: "en" | "ml",
): Promise<Result<{ token: string }>> {
  try {
    await headers(); // keep this action dynamic per request
    return { ok: true, ...(await startSession(slug, { qrCode: qr, language })) };
  } catch (e) {
    return fail(e);
  }
}

export async function saveFeedbackAction(
  token: string,
  slug: string,
  input: FeedbackInput,
): Promise<Result<object>> {
  try {
    const saved = await saveFeedback(token, slug, input); // the response id stays on the server
    if (saved.shouldNotify) after(() => notifyNewFeedback(saved.responseId));
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function createDraftAction(
  token: string,
  slug: string,
  input: DraftInput,
): Promise<Result<{ outcome: DraftOutcome }>> {
  try {
    const h = await headers();
    const clientKey = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null;
    return { ok: true, outcome: await createDraft(token, slug, input, undefined, {
        clientKey,
        onFeedbackSaved: (saved) => {
          if (saved.shouldNotify) after(() => notifyNewFeedback(saved.responseId));
        },
      }) };
  } catch (e) {
    return fail(e);
  }
}

export async function recordEventAction(token: string, slug: string, type: PublicEvent): Promise<Result<object>> {
  try {
    await recordEvent(token, slug, type);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
