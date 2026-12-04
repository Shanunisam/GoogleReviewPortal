import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { requireUser } from "@/lib/session";
import { isPlatformAdmin } from "@/server/audit";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const admin = await isPlatformAdmin(user.id);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link href="/dashboard" className="font-semibold text-teal-800">
            Review Assistant
          </Link>
          <div className="flex items-center gap-4">
            {admin && (
              <Link href="/admin" className="text-sm text-teal-700 underline">
                Admin
              </Link>
            )}
            <span className="hidden text-sm text-slate-500 sm:inline">{user.email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
