import Link from "next/link";
import { formatDate } from "@/components/dashboard/format";
import { requireUser } from "@/lib/session";
import { listBusinessOptions } from "@/server/admin";
import { listBatches } from "@/server/qr";
import { allocateBatchAction, createBatchAction } from "./actions";

export default async function AdminQrPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; allocated?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const [batches, businesses] = await Promise.all([listBatches(user.id), listBusinessOptions(user.id)]);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">QR batches</h1>
      {sp.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {sp.error}
        </p>
      )}
      {sp.created && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Created {sp.created} codes.</p>}
      {sp.allocated && <p className="rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800">Allocated {sp.allocated} codes.</p>}

      <form action={createBatchAction} className="card flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">Batch name</span>
          <input name="name" maxLength={120} className="input" placeholder="e.g. Table stands Dec" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-semibold">How many codes</span>
          <input name="quantity" type="number" min={1} max={1000} defaultValue={12} required className="input w-28" />
        </label>
        <button type="submit" className="btn-primary">
          Create batch
        </button>
      </form>

      {batches.length === 0 ? (
        <p className="card text-sm text-slate-600">No batches yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {batches.map((b) => (
            <li key={b.id} className="card flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{b.name}</span>
                <span className="text-sm text-slate-500">
                  {b.quantity} codes · {b.assigned} in use · {formatDate(b.createdAt)}
                </span>
                <Link href={`/admin/qr/${b.id}/print`} className="ml-auto text-sm text-teal-700 underline">
                  Print sheet
                </Link>
              </div>
              {b.allocatedTo ? (
                <p className="text-sm">
                  Allocated to <strong>{b.allocatedTo}</strong>
                </p>
              ) : (
                <form action={allocateBatchAction.bind(null, b.id)} className="flex flex-wrap items-center gap-2">
                  <select name="businessId" required className="input" aria-label={`Business for ${b.name}`} defaultValue="">
                    <option value="" disabled>
                      Choose a business
                    </option>
                    {businesses.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  <button type="submit" className="btn-secondary">
                    Allocate
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
