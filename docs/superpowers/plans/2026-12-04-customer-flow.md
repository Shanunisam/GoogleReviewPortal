# Customer Feedback Flow (Step 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A customer who scans a QR code lands on a branded mobile page, gives a 1–5 star rating, picks neutral tags, writes comments, optionally gets an AI draft built only from what they wrote, edits it, and either copies it and opens Google or sends private feedback — with both options always available.

**Architecture:** `/l/[slug]` server component loads public location data and renders a client `FeedbackFlow`. Server actions in `src/app/l/[slug]/actions.ts` call services in `src/server/feedback.ts` (sessions, responses, events) and `src/server/review-draft.ts` (AI draft). The AI call sits behind a `DraftGenerator` interface: production uses Claude Haiku 5.5 via `@anthropic-ai/sdk` structured outputs; tests inject a fake. A public session is an opaque random token kept by the browser; only its SHA-256 hash is stored.

**Tech Stack:** as step 1, plus `@anthropic-ai/sdk` 1.17 (`messages.parse` + `zodOutputFormat`), model `claude-haiku-5-5`.

**Spec:** `docs/specs/prd.md` §6.1–6.5, §8, §9, §13, §16.

## Global Constraints

- Google review button and private-feedback option are shown for every rating, same prominence (PRD §9.1–9.3, §19.11, §19.21).
- One neutral tag set per category, identical for all ratings, never preselected (§6.2, §9.14).
- AI uses only the customer's rating, selected tags and comment; preserves negatives; no keywords/promo (§6.3, §13). Rating alone → no generated experience (needs_more_detail).
- Draft is editable; nothing is posted automatically; never claim a review was published (§19.10).
- Clipboard copy only on a user tap; on failure show text + Copy button + paste instructions (§6.4).
- Contact details collected only with an explicit consent checkbox (§6.2, §6.5).
- No customer login. URLs expose slugs/codes only, never ids (§6.1).
- AI unavailable → private feedback and manual review still work (§16).
- Languages: English and Malayalam for UI and drafts.
- Draft limits: max 5 drafts per session, 300 per business per hour; input comment ≤ 1000 chars; draft ≤ 1200 chars; `max_tokens` 800; request timeout 20s.

## Review Focus

1. A 1-star customer → Google button still visible and enabled, same as 5-star. (Task 6 UI check + Task 2 rule test.)
2. Rating only, no tags/comment → no AI call, "add a detail" prompt. (Task 3 test.)
3. Forged/expired session token or token for another location → rejected, nothing stored. (Task 2 tests.)
4. Double-tap submit on private feedback → one row. (Task 2 idempotency test.)
5. Model returns refusal/garbage/over-long text or times out → friendly fallback, flow continues. (Task 3 tests.)

---

### Task 1: Schema for sessions, responses, drafts, events + tag catalogue

**Files:** Modify `src/db/schema.ts`; Create `src/lib/tags.ts`, `drizzle/0001_*.sql`; Test `tests/tags.test.ts`, extend `tests/schema.test.ts` reset list in `tests/setup/db.ts`.

**Interfaces (Produces):**
- Tables: `feedback_sessions(id, business_id, location_id, qr_code_id null, token_hash unique, language, started_at, completed_at null)`; `feedback_responses(id, business_id, location_id, session_id unique, rating 1–5, tags text[], comment, kind 'private'|'public', status 'new'|'in_progress'|'resolved'|'closed' default new, needs_attention bool, customer_name, customer_contact, contact_consent bool, posted_self_report bool, created_at, updated_at)`; `review_drafts(id, business_id, session_id, language, tone, source_text, draft_text, model, created_at, copied_at null)`; `events(id, business_id, location_id, session_id null, type, metadata jsonb, created_at)`.
- `TAGS: Record<category, {key: string; en: string; ml: string}[]>`, `tagsFor(category): Tag[]` (falls back to `other`), `isValidTag(category, key): boolean`.

- [ ] Test: every category returns ≥5 tags; `tagsFor("unknown")` equals `tagsFor("other")`; restaurant includes `food_quality`, `waiting_time`, `cleanliness`; no tag label contains praise/complaint words (`/great|tasty|bad|slow|friendly|rude/i`).
- [ ] Run → FAIL; implement; generate migration; run → PASS; commit `feat: feedback schema and neutral tags`.

### Task 2: Feedback session and response services

**Files:** Create `src/server/feedback.ts`, `src/lib/public-location.ts`; Test `tests/feedback.test.ts`.

**Interfaces:**
- `getPublicLocation(slug): Promise<PublicLocation | null>` → `{ locationId, businessId, businessName, locationName, category, googleReviewUrl, slug }` (null if inactive/unknown).
- `startSession(slug, { qrCode?: string, language: 'en'|'ml' }): Promise<{ token: string }>` (32-byte base64url; stores hash; links qr only if that code belongs to the same location; logs `session_started`).
- `resolveSession(token, slug): Promise<SessionCtx>` → throws AppError NOT_FOUND if unknown, other location, or older than 24h.
- `saveFeedback(token, slug, input: { rating, tags, comment, kind, contact?: {name, contact, consent} }): Promise<{ responseId }>` — upserts the session's one response (idempotent per session); validates rating 1–5, tags via `isValidTag`, comment ≤1000; contact stored only if `consent === true`; `needs_attention = rating <= 2`; private kind sets `completed_at`.
- `recordEvent(token, slug, type: 'google_opened'|'draft_copied'|'posted_self_report'|'copy_failed')` (allowlisted; `posted_self_report` sets flag).

- [ ] Tests: start→save private round-trips; second save updates same row; token for location A rejected on B; garbage token rejected; rating 0/6 → INVALID; unknown tag → INVALID; contact dropped without consent; 2-star sets needs_attention; QR code from another location not linked; unknown event type → INVALID.
- [ ] Fail → implement → pass → commit `feat: public feedback sessions and responses`.

### Task 3: AI review draft service

**Files:** Create `src/server/review-draft.ts`, `src/server/draft-generator.ts`; Test `tests/review-draft.test.ts`.

**Interfaces:**
- `type DraftRequest = { rating: number; tags: string[] /* labels */; comment: string; language: 'en'|'ml'; tone: 'natural'|'concise'|'detailed'; businessName: string }`
- `interface DraftGenerator { generate(req: DraftRequest): Promise<{ draft: string; needsMoreDetail: boolean }> }`
- `anthropicDraftGenerator: DraftGenerator` (Haiku 5.5, `messages.parse` + zod schema `{draft, needs_more_detail}`, `output_config.effort: "low"`, `max_tokens: 800`, timeout 20s, `maxRetries: 1`; refusal or parse failure → throws `DraftUnavailableError`).
- `createDraft(token, slug, input: {rating, tags, comment, language, tone}, gen = anthropicDraftGenerator): Promise<{ kind: 'draft'; draft: string } | { kind: 'needs_detail' } | { kind: 'unavailable' }>` — saves feedback (kind 'public') first; rating-only (no tags, comment < 15 chars trimmed) → `needs_detail` without calling gen; enforces per-session (5) and per-business-hour (300) limits → `unavailable`; trims/caps draft at 1200 chars; stores `review_drafts` row; logs `draft_created`.

- [ ] Tests (fake generator): rating only → needs_detail and fake not called; tags+comment → draft stored and returned; generator throws → unavailable and feedback still saved; 6th draft in a session → unavailable; over-long output capped at 1200; empty output → unavailable; tags passed to generator as labels in chosen language.
- [ ] Fail → implement → pass → commit `feat: ai review draft service`.

### Task 4: Customer i18n strings

**Files:** Create `src/lib/i18n.ts`; Test `tests/i18n.test.ts`.

**Interfaces:** `t(lang, key)`; `STRINGS.en` and `STRINGS.ml` with identical key sets, including PRD copy: heading "How was your experience?", "Your honest feedback helps this business understand what is working and what can be improved.", "Share feedback privately", "Write a Google review", "Copy review and continue to Google", fallback text from §6.4.

- [ ] Test: en and ml have the same keys and no empty values. Fail → implement → pass → commit `feat: customer strings in english and malayalam`.

### Task 5: Server actions

**Files:** Create `src/app/l/[slug]/actions.ts`.

**Interfaces:** `startSessionAction(slug, qr?, lang)`, `saveFeedbackAction(token, slug, input)`, `createDraftAction(token, slug, input)`, `recordEventAction(token, slug, type)` — thin wrappers returning `{ ok: true, ... } | { ok: false, error: string }`; never throw to the client.

- [ ] Covered by Task 2/3 service tests + Task 6 browser check. Commit with Task 6.

### Task 6: Customer landing page and flow UI

**Files:** Replace `src/app/l/[slug]/page.tsx`; Create `src/components/feedback/feedback-flow.tsx`, `star-rating.tsx`, `tag-picker.tsx`, `draft-editor.tsx`, `google-handoff.tsx`, `private-form.tsx`, `thank-you.tsx`.

Flow: rating → tags + comment (+ follow-up hint by rating, wording only) → two equal buttons: "Write a Google review" / "Share feedback privately".
- Google path: "Help me write it" (AI) or "I'll write my own" → editable textarea → "Copy review and continue to Google" (copies via `navigator.clipboard.writeText` in the tap handler, then `window.open(googleUrl)`), fallback panel with Copy + Open Google + "I have posted my review".
- Private path: comment confirm + optional contact with consent checkbox → thank-you screen.
- Language toggle EN/ML in header; `?qr=` passed to `startSession`.

- [ ] Playwright check at 390×844: 1★ and 5★ both show both buttons; rating-only AI → "add a detail" message; private submit → thank-you; Google path with fake key → unavailable message and manual textarea works. Screenshot each.
- [ ] `npm run build` passes; commit `feat: customer feedback flow ui`.

### Task 7: Verification

- [ ] `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` all clean; final review by a fresh reviewer.
