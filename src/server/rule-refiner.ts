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
  // A label like "Cleanliness: Spotless" is a topic with the phrase the customer picked for their rating.
  const described: string[] = [];
  const plain: string[] = [];
  for (const label of req.tags) {
    const i = label.indexOf(": ");
    if (i > 0) {
      const topic = label.slice(0, i);
      const phrase = label.slice(i + 2);
      if (lower.includes(phrase.toLowerCase())) continue;
      const shown = language === "en" ? phrase.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) : phrase;
      described.push(`${topic}: ${shown}.`);
    } else if (!lower.includes(label.toLowerCase())) {
      plain.push(language === "en" ? label.toLowerCase() : label);
    }
  }

  let topics = "";
  if (plain.length) {
    const list = joinList(plain, language);
    if (language === "ml") topics = body || described.length ? `കൂടാതെ ശ്രദ്ധിച്ചത്: ${list}.` : `ശ്രദ്ധിച്ചത്: ${list}.`;
    else topics = body || described.length ? `Also worth mentioning: ${list}.` : `Worth mentioning: ${list}.`;
  }
  const draft = [body, ...described, topics].filter(Boolean).join(" ");
  return draft ? { draft, needsMoreDetail: false } : { draft: "", needsMoreDetail: true };
}

export const ruleDraftGenerator: DraftGenerator = {
  model: "rules-v1",
  async generate(req) {
    return refineReview(req);
  },
};
