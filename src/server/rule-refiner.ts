import type { DraftGenerator, DraftRequest, DraftResult } from "./draft-generator";

/**
 * Built-in review tidier: no AI, no external service, no cost per use.
 * It only cleans up the customer's own words (spacing, capitals, punctuation, a few common
 * chat spellings), removes phone numbers and emails, and names picked topics the comment
 * didn't mention. It never adds an opinion, a fact or praise the customer didn't write.
 */

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const PHONE = /\+?\d[\d\s-]{8,}\d/g;

// Whole-word fixes for common chat spellings (English only).
const SPELLING: [RegExp, string][] = [
  [/\bnyc\b/gi, "nice"],
  [/\bgud\b/gi, "good"],
  [/\b(bcoz|bcuz|bcz|coz|cuz)\b/gi, "because"],
  [/\bgr8\b/gi, "great"],
  [/\bu\b/gi, "you"],
  [/\bur\b/gi, "your"],
  [/\b(plz|pls)\b/gi, "please"],
  [/\b(thx|thnx|thnks)\b/gi, "thanks"],
  [/\bteh\b/gi, "the"],
  [/\brecieve/gi, "receive"],
  [/\bdefinately\b/gi, "definitely"],
  [/\bwierd\b/gi, "weird"],
  [/\bseperate/gi, "separate"],
  [/\bverry\b/gi, "very"],
];

function isShouting(s: string): boolean {
  const letters = s.match(/[A-Za-z]/g) ?? [];
  if (letters.length < 8) return false;
  return letters.filter((c) => c >= "A" && c <= "Z").length / letters.length > 0.7;
}

function tidy(text: string, language: "en" | "ml"): string {
  let s = text.replace(EMAIL, " ").replace(PHONE, " ");
  s = s.replace(/\s+/g, " ").trim();
  if (language === "en") {
    if (isShouting(s)) s = s.toLowerCase();
    for (const [re, to] of SPELLING) s = s.replace(re, to);
    s = s.replace(/\bi'(m|ve|d|ll)\b/gi, (_, x: string) => `I'${x.toLowerCase()}`).replace(/\bi\b/g, "I");
  }
  s = s
    .replace(/([!?])\1+/g, "$1")
    .replace(/,{2,}/g, ",")
    .replace(/ +([,.!?;:])/g, "$1")
    .replace(/([,!?;:])(?=\p{L})/gu, "$1 ")
    .replace(/(\p{L}{2,})\.(?=\p{L}{2,})/gu, "$1. ")
    .replace(/^[\s,.;:!?-]+/, "")
    .trim();
  if (!/\p{L}/u.test(s)) return "";
  if (language === "en") {
    s = s.replace(/^\p{Ll}/u, (c) => c.toUpperCase()).replace(/([.!?]\s+)(\p{Ll})/gu, (_, p: string, c: string) => p + c.toUpperCase());
  }
  if (!/[.!?…]$/.test(s)) s += ".";
  return s;
}

function joinList(items: string[], language: "en" | "ml"): string {
  if (language === "ml" || items.length < 2) return items.join(", ");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export function refineReview(req: DraftRequest): DraftResult {
  const language = req.language === "ml" ? "ml" : "en";
  const body = tidy(req.comment, language);
  const lower = req.comment.toLowerCase();
  const missing = req.tags
    .filter((label) => !lower.includes(label.toLowerCase()))
    .map((label) => (language === "en" ? label.toLowerCase() : label));

  let topics = "";
  if (missing.length) {
    const list = joinList(missing, language);
    if (language === "ml") topics = body ? `കൂടാതെ ശ്രദ്ധിച്ചത്: ${list}.` : `ശ്രദ്ധിച്ചത്: ${list}.`;
    else topics = body ? `Also worth mentioning: ${list}.` : `Worth mentioning: ${list}.`;
  }
  const draft = [body, topics].filter(Boolean).join(" ");
  return draft ? { draft, needsMoreDetail: false } : { draft: "", needsMoreDetail: true };
}

export const ruleDraftGenerator: DraftGenerator = {
  model: "rules-v1",
  async generate(req) {
    return refineReview(req);
  },
};
