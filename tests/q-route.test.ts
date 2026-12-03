import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/q/[code]/route";
import { createBusinessWithOwner, createLocation } from "@/server/businesses";
import { allocateQrBatch, assignQr, createQrBatch } from "@/server/qr";
import { makeUser } from "./helpers";
import { resetDb } from "./setup/db";

beforeEach(resetDb);

function call(code: string) {
  const req = new Request(`http://localhost:3000/q/${code}`, { headers: { "user-agent": "test" } });
  return GET(req, { params: Promise.resolve({ code }) });
}

describe("GET /q/[code]", () => {
  it("redirects an active code to its location page", async () => {
    const admin = await makeUser({ admin: true });
    const owner = await makeUser();
    const b = await createBusinessWithOwner(owner, { name: "Cafe", category: "restaurant" });
    const loc = await createLocation(owner, b.id, { name: "Main", googleReviewUrl: "https://g.page/r/a/review" });
    const { batchId, codes } = await createQrBatch(admin, { name: "B", quantity: 1 });
    await allocateQrBatch(admin, batchId, b.id);
    await assignQr(owner, codes[0], { locationId: loc.id });

    const res = await call(codes[0]);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`http://localhost:3000/l/${loc.slug}?qr=${codes[0]}`);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("sends unknown codes to the inactive page", async () => {
    const res = await call("ZZZZZZZZ");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/qr-inactive?reason=unknown");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
