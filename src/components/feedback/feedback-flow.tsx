"use client";

import { useEffect, useRef, useState } from "react";
import {
  createDraftAction,
  recordEventAction,
  saveFeedbackAction,
  startSessionAction,
} from "@/app/l/[slug]/actions";
import { t as translate, type Lang, type StringKey } from "@/lib/i18n";
import { phraseFor } from "@/lib/graded-phrases";
import type { Tag } from "@/lib/tags";

type Props = {
  slug: string;
  businessName: string;
  locationName: string;
  googleReviewUrl: string;
  tags: Tag[];
  qr: string | null;
  initialLang: Lang;
  /** "rules": built-in tidier of the customer's own words; "ai": AI draft from their answers. */
  helper: "ai" | "rules";
};

type Step = "rate" | "google" | "handoff" | "private" | "thanks-private" | "thanks-posted";
type Tone = "concise" | "natural" | "detailed";
type Notice = "needs_detail" | "unavailable" | null;

const tokenKey = (slug: string) => `fb-token:${slug}`;

function readStored(slug: string): string | null {
  try {
    return sessionStorage.getItem(tokenKey(slug));
  } catch {
    return null;
  }
}
function store(slug: string, token: string) {
  try {
    sessionStorage.setItem(tokenKey(slug), token);
  } catch {
    /* private mode: keep in memory only */
  }
}

export function FeedbackFlow(props: Props) {
  const { slug, businessName, locationName, googleReviewUrl, tags, qr } = props;
  const [lang, setLang] = useState<Lang>(props.initialLang);
  const rules = props.helper === "rules";
  const t = (key: StringKey, vars?: Record<string, string | number>) =>
    translate(lang, key, { business: businessName, ...vars });

  const [token, setToken] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("rate");
  const [rating, setRating] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [tone, setTone] = useState<Tone>("natural");
  const [review, setReview] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [drafted, setDrafted] = useState(false);
  // What the current AI draft was written from, so a changed rating or comment drops a stale draft.
  const [draftBasis, setDraftBasis] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [contact, setContact] = useState({ name: "", contact: "", consent: false });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const existing = readStored(slug);
    const pending = existing
      ? Promise.resolve({ ok: true as const, token: existing })
      : startSessionAction(slug, qr, props.initialLang);
    pending.then((r) => {
      if (r.ok) {
        setToken(r.token);
        store(slug, r.token);
      } else setError(r.error);
    });
  }, [slug, qr, props.initialLang]);

  function handleFailure(r: { ok: false; error: string; expired?: boolean }) {
    if (r.expired) {
      try {
        sessionStorage.removeItem(tokenKey(slug));
      } catch {}
      setExpired(true);
    }
    setError(r.expired ? t("sessionExpired") : t("errorGeneric"));
  }

  const feedback = (kind: "private" | "public") => ({
    rating,
    tags: picked,
    comment,
    kind,
    ...(kind === "private" ? { contact } : {}),
  });

  async function goGoogle() {
    if (!token) return;
    setError(null);
    setBusy(true);
    const r = await saveFeedbackAction(token, slug, feedback("public"));
    setBusy(false);
    if (!r.ok) return handleFailure(r);
    const basis = JSON.stringify([rating, picked, comment]);
    if (drafted && draftBasis !== basis) {
      setDrafted(false);
      setReview(comment.trim());
      setNotice(null);
    } else if (!review) setReview(comment.trim());
    setStep("google");
  }

  async function askForDraft() {
    if (!token) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    const r = await createDraftAction(token, slug, { rating, tags: picked, comment, language: lang, tone });
    setBusy(false);
    if (!r.ok) return handleFailure(r);
    if (r.outcome.kind === "draft") {
      setReview(r.outcome.draft);
      setDrafted(true);
      setDraftBasis(JSON.stringify([rating, picked, comment]));
    } else setNotice(r.outcome.kind);
  }

  function copyAndContinue() {
    if (!token || !review.trim()) return;
    // Both calls start inside the tap so browsers allow the clipboard write and the new tab.
    const copying = navigator.clipboard?.writeText(review.trim());
    window.open(googleReviewUrl, "_blank", "noopener");
    setStep("handoff");
    void recordEventAction(token, slug, "google_opened");
    if (!copying) {
      setCopyState("failed");
      void recordEventAction(token, slug, "copy_failed");
      return;
    }
    copying.then(
      () => {
        setCopyState("copied");
        void recordEventAction(token, slug, "draft_copied");
      },
      () => {
        setCopyState("failed");
        void recordEventAction(token, slug, "copy_failed");
      },
    );
  }

  async function copyOnly() {
    try {
      await navigator.clipboard.writeText(review.trim());
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  async function sendPrivately(e: React.FormEvent) {
    e.preventDefault();
    if (!token || busy) return;
    setError(null);
    setBusy(true);
    const r = await saveFeedbackAction(token, slug, feedback("private"));
    setBusy(false);
    if (!r.ok) return handleFailure(r);
    setStep("thanks-private");
  }

  async function postedSelfReport() {
    if (token) await recordEventAction(token, slug, "posted_self_report");
    setStep("thanks-posted");
  }

  const hint = rating === 0 ? null : rating <= 2 ? t("commentHintLow") : rating === 3 ? t("commentHintMid") : t("commentHintHigh");

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-10 pt-4">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold leading-tight">{businessName}</p>
          <p className="text-sm text-slate-500">{locationName}</p>
        </div>
        <button
          type="button"
          onClick={() => setLang(lang === "en" ? "ml" : "en")}
          className="rounded-full border border-slate-300 px-3 py-1 text-sm"
        >
          {t("language")}
        </button>
      </header>

      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {expired ? null : step === "rate" ? (
        <section className="flex flex-col gap-6">
          <div>
            <h1 className="text-2xl font-bold">{t("heading")}</h1>
            <p className="mt-1 text-slate-600">{t("subheading")}</p>
          </div>

          <fieldset>
            <legend className="sr-only">{t("rateLabel")}</legend>
            <div className="flex justify-between gap-1" role="radiogroup" aria-label={t("rateLabel")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={t(n === 1 ? "starN" : "starsN", { n })}
                  onClick={() => setRating(n)}
                  className={`flex size-14 items-center justify-center rounded-xl text-3xl transition ${
                    n <= rating ? "bg-amber-100 text-amber-500" : "bg-white text-slate-300 ring-1 ring-slate-200"
                  }`}
                >
                  ★
                </button>
              ))}
            </div>
          </fieldset>

          {rating > 0 && (
            <>
              <fieldset>
                <legend className="font-semibold">{t("whatStoodOut")}</legend>
                <p className="mb-3 text-sm text-slate-500">{t("pickAny")}</p>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const on = picked.includes(tag.key);
                    return (
                      <button
                        key={tag.key}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPicked(on ? picked.filter((k) => k !== tag.key) : [...picked, tag.key])}
                        className={`rounded-2xl border px-3 py-2 text-left text-sm ${
                          on ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white"
                        }`}
                      >
                        <span className="block text-xs opacity-75">{tag[lang]}</span>
                        <span className="block font-medium">{phraseFor(tag.key, rating, lang)}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <label className="flex flex-col gap-1">
                <span className="font-semibold">{t("commentLabel")}</span>
                {hint && <span className="text-sm text-slate-500">{hint}</span>}
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={1000}
                  rows={4}
                  className="input"
                />
              </label>

              <div className="flex flex-col gap-3">
                <p className="text-xs text-slate-500">{t("sharedWith")}</p>
                <p className="font-semibold">{t("chooseNext")}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button type="button" onClick={goGoogle} disabled={busy || !token} className="btn-primary py-3">
                    {t("writeGoogle")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep("private")}
                    disabled={!token}
                    className="btn-primary bg-slate-800 py-3 hover:bg-slate-900"
                  >
                    {t("sharePrivately")}
                  </button>
                </div>
                <p className="text-xs text-slate-500">{t("bothAvailable")}</p>
              </div>
            </>
          )}
        </section>
      ) : step === "google" ? (
        <section className="flex flex-col gap-4">
          <button type="button" onClick={() => setStep("rate")} className="self-start text-sm text-teal-700 underline">
            ← {t("back")}
          </button>
          <h1 className="text-xl font-bold">
            {drafted ? t(rules ? "tidyReadyHeading" : "draftReadyHeading") : t("writeGoogle")}
          </h1>
          {drafted && <p className="text-sm text-slate-600">{t(rules ? "tidyReadyBody" : "draftReadyBody")}</p>}

          {!drafted && (
            <div className="card flex flex-col gap-3">
              <div className={rules ? "hidden" : "flex items-center gap-2 text-sm"}>
                <span className="text-slate-600">{t("toneLabel")}:</span>
                {(["concise", "natural", "detailed"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={tone === v}
                    onClick={() => setTone(v)}
                    className={`rounded-full px-3 py-1 ${tone === v ? "bg-teal-700 text-white" : "bg-slate-100"}`}
                  >
                    {t(v === "concise" ? "toneConcise" : v === "natural" ? "toneNatural" : "toneDetailed")}
                  </button>
                ))}
              </div>
              <button type="button" onClick={askForDraft} disabled={busy} className="btn-secondary">
                {busy ? t(rules ? "tidying" : "drafting") : t(rules ? "tidyButton" : "helpMeWrite")}
              </button>
            </div>
          )}

          {notice && (
            <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {notice === "needs_detail" ? t("needsDetail") : t("aiUnavailable")}
            </p>
          )}

          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t("yourReview")}</span>
            <textarea
              value={review}
              onChange={(e) => setReview(e.target.value)}
              rows={7}
              maxLength={4000}
              className="input"
            />
            {drafted && <span className="text-xs text-slate-500">{t(rules ? "tidyNote" : "aiNote")}</span>}
          </label>

          <button type="button" onClick={copyAndContinue} disabled={!review.trim()} className="btn-primary py-3">
            {t("copyAndContinue")}
          </button>
        </section>
      ) : step === "handoff" ? (
        <section className="flex flex-col gap-4">
          <h1 className="text-xl font-bold">{t("handoffHeading")}</h1>
          <p className="text-slate-600">{t("handoffBody")}</p>
          <p className="text-lg font-semibold" aria-label={t(rating === 1 ? "starN" : "starsN", { n: rating })}>
            <span aria-hidden className="text-amber-500">
              {"★".repeat(rating)}
              <span className="text-slate-300">{"★".repeat(5 - rating)}</span>
            </span>{" "}
            <span className="text-sm font-normal text-slate-600">{t("handoffRating")}</span>
          </p>
          {copyState === "failed" && (
            <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {t("copyFailed")}
            </p>
          )}
          <textarea readOnly value={review} rows={6} className="input" onFocus={(e) => e.currentTarget.select()} />
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={copyOnly} className="btn-secondary">
              {copyState === "copied" ? t("copied") : t("copy")}
            </button>
            <a href={googleReviewUrl} target="_blank" rel="noopener" className="btn-primary">
              {t("openGoogle")}
            </a>
          </div>
          <p className="text-xs text-slate-500">{t("googleSignInNote")}</p>
          <button type="button" onClick={postedSelfReport} className="btn-secondary">
            {t("postedSelfReport")}
          </button>
        </section>
      ) : step === "private" ? (
        <form onSubmit={sendPrivately} className="flex flex-col gap-4">
          <button type="button" onClick={() => setStep("rate")} className="self-start text-sm text-teal-700 underline">
            ← {t("back")}
          </button>
          <h1 className="text-xl font-bold">{t("privateHeading")}</h1>
          <p className="text-sm text-slate-600">{t("privateBody")}</p>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t("privateComment")}</span>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={5} className="input" />
          </label>
          <fieldset className="card flex flex-col gap-3">
            <legend className="px-1 text-sm font-semibold">{t("contactOptional")}</legend>
            <input
              placeholder={t("contactName")}
              value={contact.name}
              onChange={(e) => setContact({ ...contact, name: e.target.value })}
              maxLength={120}
              autoComplete="name"
              className="input"
            />
            <input
              placeholder={t("contactDetail")}
              value={contact.contact}
              onChange={(e) => setContact({ ...contact, contact: e.target.value })}
              maxLength={160}
              className="input"
            />
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={contact.consent}
                onChange={(e) => setContact({ ...contact, consent: e.target.checked })}
                className="mt-0.5 size-4"
              />
              {t("contactConsent")}
            </label>
          </fieldset>
          <button type="submit" disabled={busy} className="btn-primary py-3">
            {busy ? t("sending") : t("sendPrivately")}
          </button>
        </form>
      ) : (
        <section className="flex flex-col items-center gap-3 py-10 text-center">
          <div aria-hidden className="text-5xl">
            🙏
          </div>
          <h1 className="text-2xl font-bold">{t("thanksHeading")}</h1>
          <p className="text-slate-600">{step === "thanks-private" ? t("thanksPrivate") : t("thanksPosted")}</p>
          {step === "thanks-private" && (
            <>
              <p className="mt-4 text-sm text-slate-500">{t("alsoGoogle")}</p>
              <button type="button" onClick={goGoogle} disabled={busy} className="btn-secondary">
                {t("writeGoogle")}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
