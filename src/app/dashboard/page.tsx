import Link from "next/link";
import { redirect } from "next/navigation";
import { categoryLabel } from "@/lib/categories";
import { requireUser } from "@/lib/session";
import { listBusinessesForUser } from "@/server/businesses";

export default async function DashboardPage() {
  const user = await requireUser();
  const list = await listBusinessesForUser(user.id);
  if (list.length === 0) redirect("/dashboard/new-business");
  if (list.length === 1) redirect(`/dashboard/${list[0].id}`);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Your businesses</h1>
        <Link href="/dashboard/new-business" className="btn-secondary">
          Add business
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((b) => (
          <li key={b.id}>
            <Link href={`/dashboard/${b.id}`} className="card block hover:border-teal-600">
              <p className="font-semibold">{b.name}</p>
              <p className="text-sm text-slate-500">{categoryLabel(b.category)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
