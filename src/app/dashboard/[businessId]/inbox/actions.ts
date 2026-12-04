"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FeedbackStatus } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { AppError } from "@/server/errors";
import { addFeedbackNote, updateFeedbackStatus } from "@/server/inbox";

function back(businessId: string, id: string, error?: string): never {
  const path = `/dashboard/${businessId}/inbox/${id}`;
  revalidatePath(path);
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : path);
}

const msg = (e: unknown) => (e instanceof AppError ? e.message : "Something went wrong. Please try again.");

export async function setStatusAction(businessId: string, id: string, form: FormData) {
  const user = await requireUser();
  let error: string | undefined;
  try {
    await updateFeedbackStatus(user.id, businessId, id, String(form.get("status")) as FeedbackStatus);
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    error = msg(e);
  }
  back(businessId, id, error);
}

export async function addNoteAction(businessId: string, id: string, form: FormData) {
  const user = await requireUser();
  let error: string | undefined;
  try {
    await addFeedbackNote(user.id, businessId, id, String(form.get("note") ?? ""));
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    error = msg(e);
  }
  back(businessId, id, error);
}
