import { getUser } from "@/lib/session";
import { qrUrl } from "@/lib/qr-code";
import { qrPng, qrSvg } from "@/lib/qr-image";
import { getQrForMember } from "@/server/qr";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await getUser();
  if (!user) return new Response("Not found", { status: 404 });
  const qr = await getQrForMember(user.id, code).catch(() => null);
  if (!qr) return new Response("Not found", { status: 404 });
  const format = new URL(req.url).searchParams.get("format") === "svg" ? "svg" : "png";
  const headers = {
    "Content-Disposition": `attachment; filename="qr-${qr.code}.${format}"`,
    "Cache-Control": "private, no-store",
  };
  if (format === "svg") {
    return new Response(await qrSvg(qrUrl(qr.code)), { headers: { ...headers, "Content-Type": "image/svg+xml" } });
  }
  return new Response(new Uint8Array(await qrPng(qrUrl(qr.code))), { headers: { ...headers, "Content-Type": "image/png" } });
}
