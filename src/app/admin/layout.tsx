import Link from "next/link";
import { notFound } from "next/navigation";
import { SignOutButton } from "@/components/sign-out-button";
import { requireUser } from "@/lib/session";
import { isPlatformAdmin } from "@/server/audit";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-slate-900 text-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-4">
            <span className="font-semibold">Platform admin</span>
            <Link href="/admin" className="text-sm underline-offset-4 hover:underline">
              Businesses
            </Link>
            <Link href="/admin/qr" className="text-sm underline-offset-4 hover:underline">
              QR batches
            </Link>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/dashboard" className="underline-offset-4 hover:underline">
              Dashboard
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}
