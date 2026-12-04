"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { AppError } from "@/server/errors";
import { assignQr, setQrStatus } from "@/server/qr";

function done(businessId: string, error?: string): never {
  const path = `/dashboard/${businessId}/qr`;
  revalidatePath(path);
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : `${path}?saved=1`);
}

const msg = (e: unknown) => {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return "Something went wrong. Please try again.";
};

export async function assignQrAction(businessId: string, code: string, form: FormData) {
  const user = await requireUser();
  const target = String(form.get("target") ?? "");
  let error: string | undefined;
  try {
    if (target === "link") {
      await assignQr(user.id, code, { businessId, targetUrl: String(form.get("url") ?? "") });
    } else {
      await assignQr(user.id, code, { locationId: target });
    }
  } catch (e) {
    error = msg(e);
  }
  done(businessId, error);
}

export async function setQrStatusAction(businessId: string, code: string, status: "active" | "paused") {
  const user = await requireUser();
  let error: string | undefined;
  try {
    await setQrStatus(user.id, code, status);
  } catch (e) {
    error = msg(e);
  }
  done(businessId, error);
}
