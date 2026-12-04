import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { qrSvg } from "@/lib/qr-image";
import { getBatchCodes } from "@/server/qr";
import { PrintButton } from "./print-button";

export default async function PrintBatchPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params;
  const user = await requireUser();
  const codes = await getBatchCodes(user.id, batchId).catch(() => notFound());
  if (codes.length === 0) notFound();
  const svgs = await Promise.all(codes.map((c) => qrSvg(c.url)));
  return (
    <div>
      <div className="mb-4 flex items-center justify-between print:hidden">
        <p className="text-sm text-slate-600">{codes.length} codes. Print on A4; each card is about 6 × 7 cm.</p>
        <PrintButton />
      </div>
      <div className="grid grid-cols-3 gap-4 print:gap-0">
        {codes.map((c, i) => (
          <div
            key={c.code}
            className="flex break-inside-avoid flex-col items-center gap-1 rounded-lg border border-dashed border-slate-300 p-4 text-center print:rounded-none"
          >
            <div className="w-40" dangerouslySetInnerHTML={{ __html: svgs[i] }} />
            <p className="text-sm font-semibold">Scan to share feedback</p>
            <p className="font-mono text-xs tracking-widest text-slate-600">{c.code}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
