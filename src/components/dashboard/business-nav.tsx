"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function BusinessNav({ businessId, isManager }: { businessId: string; isManager: boolean }) {
  const path = usePathname();
  const base = `/dashboard/${businessId}`;
  const links = [
    { href: base, label: "Overview", exact: true },
    { href: `${base}/inbox`, label: "Inbox" },
    { href: `${base}/analytics`, label: "Analytics" },
    { href: `${base}/qr`, label: "QR codes" },
    ...(isManager ? [{ href: `${base}/settings`, label: "Settings" }] : []),
    { href: `${base}/plan`, label: "Plan" },
  ];
  return (
    <nav className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-slate-200 px-4" aria-label="Business sections">
      {links.map((l) => {
        const active = l.exact ? path === l.href : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
              active ? "border-teal-700 font-semibold text-teal-800" : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
