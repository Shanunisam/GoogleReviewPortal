"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/dashboard/actions";
import { Field, FormMessage, SubmitButton } from "./form-bits";

type Props = {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  initial?: { name: string; address: string | null; googleReviewUrl: string; isActive: boolean };
  submitLabel: string;
};

export function LocationForm({ action, initial, submitLabel }: Props) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const v = state.values;
  return (
    <form key={JSON.stringify(v ?? {})} action={formAction} className="card flex flex-col gap-4">
      <Field label="Location name" hint="For example: MG Road branch">
        <input name="name" required maxLength={120} defaultValue={v?.name ?? initial?.name} className="input" />
      </Field>
      <Field label="Address (optional)">
        <input name="address" maxLength={500} defaultValue={v?.address ?? initial?.address ?? ""} className="input" />
      </Field>
      <Field
        label="Google review link"
        hint={
          <>
            In your Google Business Profile, choose <b>Ask for reviews</b> and copy the link (https://g.page/r/…/review).
            You can also paste your Place ID.
          </>
        }
      >
        <input
          name="googleReviewUrl"
          required
          inputMode="url"
          defaultValue={v?.googleReviewUrl ?? initial?.googleReviewUrl}
          className="input"
          placeholder="https://g.page/r/…/review"
        />
      </Field>
      {initial && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" defaultChecked={v ? v.isActive === "on" : initial.isActive} className="size-4" />
          Location is active
        </label>
      )}
      <FormMessage state={state} />
      <SubmitButton>{submitLabel}</SubmitButton>
    </form>
  );
}
