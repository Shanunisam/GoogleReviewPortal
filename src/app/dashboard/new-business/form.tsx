"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form-bits";
import { BUSINESS_CATEGORIES } from "@/lib/categories";
import { createBusinessAction, type FormState } from "../actions";

export function NewBusinessForm() {
  const [state, action] = useActionState<FormState, FormData>(createBusinessAction, {});
  return (
    <form key={JSON.stringify(state.values ?? {})} action={action} className="card flex flex-col gap-4">
      <Field label="Business name">
        <input name="name" required maxLength={120} defaultValue={state.values?.name} className="input" />
      </Field>
      <Field label="Category">
        <select name="category" required className="input" defaultValue={state.values?.category ?? "restaurant"}>
          {BUSINESS_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <FormMessage state={state} />
      <SubmitButton pendingText="Creating…">Continue</SubmitButton>
    </form>
  );
}
