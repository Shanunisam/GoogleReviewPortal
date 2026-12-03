"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { createBusinessWithOwner, createLocation, updateLocation } from "@/server/businesses";
import { AppError } from "@/server/errors";

export type FormState = { error?: string; ok?: boolean; values?: Record<string, string> };

function message(e: unknown): string {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return "Something went wrong. Please try again.";
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "");

/** React resets uncontrolled forms after an action; send typed values back so nothing is lost on error. */
const keep = (f: FormData): Record<string, string> =>
  Object.fromEntries([...f.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")) as [string, string][]);

export async function createBusinessAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  let id: string;
  try {
    const b = await createBusinessWithOwner(user.id, { name: str(form, "name"), category: str(form, "category") });
    id = b.id;
  } catch (e) {
    return { error: message(e), values: keep(form) };
  }
  redirect(`/dashboard/${id}/locations/new?first=1`);
}

export async function createLocationAction(businessId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  try {
    await createLocation(user.id, businessId, {
      name: str(form, "name"),
      address: str(form, "address"),
      googleReviewUrl: str(form, "googleReviewUrl"),
    });
  } catch (e) {
    return { error: message(e), values: keep(form) };
  }
  redirect(`/dashboard/${businessId}`);
}

export async function updateLocationAction(locationId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  try {
    const loc = await updateLocation(user.id, locationId, {
      name: str(form, "name"),
      address: str(form, "address"),
      googleReviewUrl: str(form, "googleReviewUrl"),
      isActive: form.get("isActive") === "on",
    });
    revalidatePath(`/dashboard/${loc.businessId}`);
  } catch (e) {
    return { error: message(e), values: keep(form) };
  }
  return { ok: true };
}
