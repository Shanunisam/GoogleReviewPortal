const COPY: Record<string, { title: string; body: string }> = {
  unassigned: {
    title: "This QR code isn't set up yet",
    body: "The business hasn't connected this code yet. Please let a staff member know.",
  },
  paused: {
    title: "This QR code is paused",
    body: "The business has paused this code for now. Please ask a staff member for help.",
  },
  retired: {
    title: "This QR code is no longer in use",
    body: "Please ask a staff member for the current code.",
  },
  error: {
    title: "Something went wrong",
    body: "We couldn't open this page right now. Please try scanning again in a moment.",
  },
  unknown: {
    title: "We couldn't find this QR code",
    body: "Check that you scanned the full code, or ask a staff member for help.",
  },
};

export const metadata = { title: "QR code not active", robots: { index: false } };

export default async function QrInactivePage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const copy = COPY[reason ?? "unknown"] ?? COPY.unknown;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <div aria-hidden className="text-4xl">🔍</div>
      <h1 className="text-xl font-bold">{copy.title}</h1>
      <p className="text-slate-600">{copy.body}</p>
    </main>
  );
}
