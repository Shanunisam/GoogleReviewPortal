export type EmailMessage = { to: string; subject: string; text: string; html: string };

export interface EmailSender {
  send(msg: EmailMessage): Promise<void>;
}

/** Resend HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
export function resendSender(apiKey: string, from: string, fetchImpl: typeof fetch = fetch): EmailSender {
  return {
    async send(msg) {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, html: msg.html }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Resend returned ${res.status}`);
    },
  };
}

/** Null when email is not configured; callers record the alert as skipped. */
export function emailSender(): EmailSender | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  return resendSender(key, process.env.EMAIL_FROM || "Review Assistant <alerts@resend.dev>");
}
