import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-12">
      <h1 className="text-3xl font-bold">BrokenLogix Review Assistant</h1>
      <p className="text-slate-600">
        Help genuine customers share honest feedback, and learn from every visit.
      </p>
      <div className="flex gap-3">
        <Link href="/sign-up" className="rounded-lg bg-teal-700 px-4 py-2 font-medium text-white">
          Get started
        </Link>
        <Link href="/sign-in" className="rounded-lg border border-slate-300 px-4 py-2 font-medium">
          Sign in
        </Link>
      </div>
    </main>
  );
}
