const FALLBACK = "/dashboard";

/** Returns a same-origin path+query for post-login navigation, or the dashboard. */
export function safeNextPath(next: string | null | undefined, origin: string): string {
  if (!next) return FALLBACK;
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== origin) return FALLBACK;
  if (!next.startsWith("/") || /^\/[\\/\s]|%09|%0a|%0d/i.test(next)) return FALLBACK;
  return url.pathname + url.search;
}
