"use server";

import { headers } from "next/headers";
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
): Promise<Result<{ responseId: string }>> {
  try {
    return { ok: true, ...(await saveFeedback(token, slug, input)) };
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
    return { ok: true, outcome: await createDraft(token, slug, input) };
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
