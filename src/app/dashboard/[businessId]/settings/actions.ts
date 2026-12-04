"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { AppError } from "@/server/errors";
import { setAlertEmails } from "@/server/notify";

export type AlertState = { error?: string; ok?: boolean; value?: string };

export async function saveAlertEmailsAction(businessId: string, _: AlertState, form: FormData): Promise<AlertState> {
  const user = await requireUser();
  const value = String(form.get("emails") ?? "");
  try {
    await setAlertEmails(user.id, businessId, value.split(/[\s,;]+/));
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    return { error: e instanceof AppError ? e.message : "Something went wrong. Please try again.", value };
  }
  revalidatePath(`/dashboard/${businessId}/settings`);
  return { ok: true, value };
}
