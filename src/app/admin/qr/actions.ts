"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { AppError } from "@/server/errors";
import { allocateQrBatch, createQrBatch } from "@/server/qr";

const msg = (e: unknown) => {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return "Something went wrong. Please try again.";
};

export async function createBatchAction(form: FormData) {
  const user = await requireUser();
  let to = "/admin/qr";
  try {
    const r = await createQrBatch(user.id, { name: String(form.get("name") ?? ""), quantity: Number(form.get("quantity")) });
    to = `/admin/qr?created=${r.codes.length}`;
  } catch (e) {
    to = `/admin/qr?error=${encodeURIComponent(msg(e))}`;
  }
  revalidatePath("/admin/qr");
  redirect(to);
}

export async function allocateBatchAction(batchId: string, form: FormData) {
  const user = await requireUser();
  let to = "/admin/qr";
  try {
    const n = await allocateQrBatch(user.id, batchId, String(form.get("businessId") ?? ""));
    to = `/admin/qr?allocated=${n}`;
  } catch (e) {
    to = `/admin/qr?error=${encodeURIComponent(msg(e))}`;
  }
  revalidatePath("/admin/qr");
  redirect(to);
}
