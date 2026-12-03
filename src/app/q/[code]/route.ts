import { resolveQr } from "@/server/qr";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  let target: string;
  try {
    const r = await resolveQr(code, req.headers.get("user-agent"));
    target = r.kind === "redirect" ? r.to : `/qr-inactive?reason=${r.reason}`;
  } catch (e) {
    console.error("qr resolve failed", e);
    target = "/qr-inactive?reason=error";
  }
  return new Response(null, {
    status: 307,
    headers: { Location: new URL(target, req.url).toString(), "Cache-Control": "no-store" },
  });
}
