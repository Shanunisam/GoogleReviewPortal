"use client";

import { useActionState } from "react";
import { saveAlertEmailsAction, type AlertState } from "./actions";

export function AlertForm({ businessId, initial }: { businessId: string; initial: string[] }) {
  const [state, action, pending] = useActionState<AlertState, FormData>(saveAlertEmailsAction.bind(null, businessId), {});
  return (
    <form action={action} className="flex flex-col gap-2" key={state.value ?? "init"}>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Send alerts to</span>
        <textarea
          name="emails"
          rows={3}
          className="input"
          defaultValue={state.value ?? initial.join("\n")}
          placeholder="one email per line"
        />
        <span className="text-xs text-slate-500">Up to 5 addresses. Leave empty to send alerts to the business owner&apos;s login email.</span>
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && <p className="text-sm text-teal-700">Saved.</p>}
      <button type="submit" disabled={pending} className="btn-primary self-start">
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
