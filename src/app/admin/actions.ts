"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PlanCode } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { setSuspended } from "@/server/admin";
import { recordPayment } from "@/server/billing";
import { AppError } from "@/server/errors";

const msg = (e: unknown) => {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return "Something went wrong. Please try again.";
};

function back(businessId: string, q: string): never {
  const path = `/admin/businesses/${businessId}`;
  revalidatePath(path);
  revalidatePath("/admin");
  redirect(`${path}?${q}`);
}

export async function recordPaymentAction(businessId: string, form: FormData) {
  const user = await requireUser();
  let q = "paid=1";
  try {
    await recordPayment(user.id, businessId, {
      plan: String(form.get("plan")) as PlanCode,
      months: Number(form.get("months")),
      amountInr: Number(form.get("amountInr")),
      note: String(form.get("note") ?? ""),
    });
  } catch (e) {
    q = `error=${encodeURIComponent(msg(e))}`;
  }
  back(businessId, q);
}

export async function setSuspendedAction(businessId: string, suspended: boolean, form: FormData) {
  const user = await requireUser();
  let q = suspended ? "suspended=1" : "restored=1";
  try {
    await setSuspended(user.id, businessId, suspended, String(form.get("reason") ?? ""));
  } catch (e) {
    q = `error=${encodeURIComponent(msg(e))}`;
  }
  back(businessId, q);
}
