export type ReviewUrlResult = { ok: true; url: string } | { ok: false; error: string };

const PLACE_ID = /^ChIJ[\w-]{10,}$/;

const isMapsPath = (p: string) => p === "/maps" || p.startsWith("/maps/");

/** host -> predicate on the parsed URL. Hosts are matched exactly. */
const ALLOWED: Record<string, (u: URL) => boolean> = {
  "search.google.com": (u) => u.pathname.startsWith("/local/writereview") && u.searchParams.has("placeid"),
  "g.page": (u) => /^\/r\/[^/]+\/review\/?$/.test(u.pathname),
  "www.google.com": (u) => isMapsPath(u.pathname),
  "google.com": (u) => isMapsPath(u.pathname),
  "maps.google.com": (u) => !u.pathname.startsWith("/url"),
  "maps.app.goo.gl": (u) => u.pathname.length > 1,
  "g.co": (u) => u.pathname.startsWith("/kgs/"),
};

const INVALID =
  "Paste the review link from your Google Business Profile (for example https://g.page/r/…/review) or your Place ID.";

export function validateGoogleReviewUrl(input: string): ReviewUrlResult {
  const value = input.trim();
  if (!value) return { ok: false, error: "A Google review link is required." };

  if (PLACE_ID.test(value)) {
    return { ok: true, url: `https://search.google.com/local/writereview?placeid=${value}` };
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: INVALID };
  }
  if (url.protocol !== "https:") return { ok: false, error: "The link must start with https://" };
  if (url.username || url.password || url.port) return { ok: false, error: INVALID };

  const check = ALLOWED[url.hostname.toLowerCase()];
  if (!check || !check(url)) return { ok: false, error: INVALID };

  return { ok: true, url: url.toString() };
}
