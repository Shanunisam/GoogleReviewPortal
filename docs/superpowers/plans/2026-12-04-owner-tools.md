# Owner Tools, Alerts, Analytics, QR Screens and Plans (Step 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners can work their feedback inbox (filter, search, notes, status), get email alerts, see funnel analytics, and manage their allocated QR codes; the platform admin can create, allocate and print QR batches, record plan payments, and suspend tenants; plan entitlements gate locations, AI drafts and alerts.

**Architecture:** Services in `src/server/*` own all rules and tenant checks (`requireMembership`); pages under `src/app/dashboard/[businessId]/*` and `src/app/admin/*` are thin server components plus server actions. Email goes through an `EmailSender` interface (Resend over `fetch` in production, console log in dev, fake in tests). Plans are a static table in `src/lib/plans.ts`; `getEntitlements(businessId)` is the one place that decides what a business may use.

**Tech Stack:** as steps 1–2; `qrcode` (already installed) for SVG/PNG; Resend HTTP API (`POST https://api.resend.com/emails`), no SDK.

**Spec:** `docs/specs/prd.md` §4.2–4.4, §6.6–6.8, §9, §11 (FeedbackNotes, Notifications, Subscriptions), §14, §17, §19.12–19.15. Billing approach: manual during pilot unless the owner picks Razorpay (decision card, 2026-12-04).

## Global Constraints

- Every business read/write goes through `requireMembership`; another tenant's id → NOT_FOUND (§19.13).
- Staff role: inbox read, notes and status only; no settings, QR assignment or billing (§4.3).
- Customer contact shown in the dashboard only when `contact_consent = true` (§6.5, §12).
- Alert emails contain business/location name, rating and a dashboard link only, never comment text or contact details (§6.7).
- Email failure never fails feedback submission; it is recorded as a failed `notifications` row (§16).
- Analytics never call a Google handoff a published review; self-reports are labelled "self-reported (unverified)" (§6.8, §19.10).
- Plans (§17): starter ₹499 (1 location, no AI drafts, no email alerts), growth ₹999 (1 location, AI drafts, email alerts), pro ₹1,999 (10 locations, AI drafts, email alerts). New business: 14-day trial with pro entitlements (ruling 2026-12-04: growth allows 1 location, which would block multi-location trials). Lapsed (period end + 7-day grace passed): customer page keeps working (private feedback and manual Google review), AI drafts and alerts off, dashboard shows a renew banner.
- Suspended business: public page and its QR codes show the inactive page; dashboard read-only banner.
- Admin actions (batch, allocate, payment, suspend) write an `admin_audit` row (§4.4).
- Dashboard URLs may contain ids (authenticated); public URLs still never do.

## Review Focus

1. Staff member or other-tenant user opens another business's feedback detail or posts a note → NOT_FOUND, nothing written. (Task 2 tests.)
2. Feedback without consent → contact not returned by `getFeedbackDetail`, and no email body ever includes comment/contact. (Task 2 + Task 4 tests.)
3. Resend down / no API key → submission succeeds, `notifications.status = 'failed'` (or `'skipped'` without key). (Task 4 test.)
4. Trial expired or lapsed → `/l/<slug>` still accepts private feedback; `createDraft` returns `unavailable` without calling the generator. (Task 7 tests.)
5. Non-admin calls any admin service → FORBIDDEN. (Task 6 + Task 8 tests.)

---

### Task 1: Schema for notes, notifications, subscriptions, audit, suspension

**Files:** Modify `src/db/schema.ts`, `tests/setup/db.ts`; Create `drizzle/0002_owner_tools.sql` (generated).

**Produces:**
- `feedback_notes(id, business_id, feedback_response_id → cascade, user_id, note text ≤2000, created_at)`
- `notifications(id, business_id, feedback_response_id null, channel 'email', recipient, status 'sent'|'failed'|'skipped', error text null, sent_at null, created_at)`
- `subscriptions(id, business_id unique, plan 'starter'|'growth'|'pro', status 'trial'|'active'|'cancelled', period_end timestamptz, created_at, updated_at)`
- `payments(id, business_id, plan, months int, amount_inr int, note text, recorded_by, created_at)`
- `admin_audit(id, admin_user_id, action varchar(40), business_id null, metadata jsonb, created_at)`
- `businesses.alert_emails text[] default '{}'`, `businesses.suspended_at timestamptz null`
- Indexes: `feedback_responses(business_id, created_at)`, `events(business_id, type, created_at)`, `events(session_id)`.

- [ ] Generate migration, run full suite → PASS (no behaviour change); commit `feat: schema for inbox, alerts, plans and audit`.

### Task 2: Inbox service

**Files:** Create `src/server/inbox.ts`; Test `tests/inbox.test.ts`.

**Produces:**
- `type InboxFilter = { locationId?: string; rating?: number; status?: FeedbackStatus; needsAttention?: boolean; kind?: 'private'|'public'; q?: string; from?: Date; to?: Date; page?: number }` (page size 25)
- `listFeedback(userId, businessId, f: InboxFilter): Promise<{ items: InboxItem[]; total: number }>` — `InboxItem = { id, createdAt, locationName, rating, tags, commentPreview (≤140), kind, status, needsAttention, hasContact }`, newest first; `q` is case-insensitive `ILIKE` on comment.
- `getFeedbackDetail(userId, businessId, id): Promise<FeedbackDetail>` — adds full comment, tag labels, `contact: {name, detail} | null` (null unless consent), `postedSelfReport`, `notes: {id, authorName, note, createdAt}[]`, `drafted: boolean`.
- `updateFeedbackStatus(userId, businessId, id, status)`; `addFeedbackNote(userId, businessId, id, note)` (1–2000 chars). All roles allowed.

- [ ] Tests: lists only own business; filter by rating/status/needsAttention/location/q; pagination total; detail hides contact without consent and shows it with; other tenant → NOT_FOUND for detail, status and note (and no note row written); empty note → INVALID; staff can add note and change status.
- [ ] Fail → implement → pass → commit `feat: feedback inbox service`.

### Task 3: Inbox and overview UI

**Files:** Create `src/app/dashboard/[businessId]/inbox/page.tsx`, `inbox/[feedbackId]/page.tsx`, `inbox/actions.ts`; Modify `src/app/dashboard/[businessId]/page.tsx` (overview cards: open needs-attention count linking to filtered inbox; nav links Inbox, Analytics, QR codes, Settings, Plan).

Filters are query params (`?rating=1&status=new&attention=1&q=…&page=2`), form with GET. Detail page: status select, note form, contact block ("Customer agreed to be contacted") or "No contact details shared", "Self-reported posted on Google (unverified)" badge.

- [ ] Playwright check at 1280×800 and 390×844: filter by 1★, open detail, add note, set resolved; screenshot; commit `feat: feedback inbox ui`.

### Task 4: Email alerts

**Files:** Create `src/lib/email.ts`, `src/server/notify.ts`, `src/app/dashboard/[businessId]/settings/page.tsx` + `actions.ts`; Modify `src/app/l/[slug]/actions.ts` (after successful private save or rating ≤2 save, call `notifyNewFeedback` via `after()` from `next/server`); Test `tests/notify.test.ts`.

**Produces:**
- `interface EmailSender { send(msg: { to: string; subject: string; text: string; html: string }): Promise<void> }`; `resendSender` (env `RESEND_API_KEY`, `EMAIL_FROM`), `emailSender()` → resend when key set, else `null`.
- `notifyNewFeedback(responseId, sender = emailSender()): Promise<void>` — once per response (skip if a notification row already exists for it); recipients = `alert_emails`, or the owners' account emails if empty; requires entitlement `emailAlerts`; subject `New feedback for {business} ({n}★)` with "Needs attention" prefix for ≤2★; body has location, rating, link `APP_URL/dashboard/{businessId}/inbox/{id}`; one `notifications` row per recipient with sent/failed/skipped.
- `setAlertEmails(userId, businessId, emails: string[])` — owner/manager; ≤5 valid emails.

- [ ] Tests (fake sender): private 4★ → one email per recipient, body has no comment text or contact; 2★ public → subject starts "Needs attention"; sender throws → rows `failed`, no throw; no sender → rows `skipped`; second call for same response sends nothing; starter plan → nothing sent; staff cannot set alert emails; invalid email → INVALID.
- [ ] Fail → implement → pass → commit `feat: email alerts for new feedback`.

### Task 5: Analytics

**Files:** Create `src/server/analytics.ts`, `src/app/dashboard/[businessId]/analytics/page.tsx`; Test `tests/analytics.test.ts`.

**Produces:** `getAnalytics(userId, businessId, { days: 7|30|90, locationId? }): Promise<Analytics>` — `{ funnel: { scans, sessions, submissions, privateFeedback, draftRequests, draftsCreated, copies, googleOpened, selfReported }, ratings: Record<1..5, number>, daily: { date: string; count: number }[] (zero-filled), topTags: { key, label, count }[] (top 8), openAttention: number }`. Scans from `qr_scans`; sessions from `feedback_sessions`; submissions = responses; others from `events` types `private_submitted`, `draft_requested`, `draft_created`, `draft_copied`, `google_opened`, `posted_self_report`.

Page: funnel as labelled number tiles (Google tile labelled "Opened Google (not verified as posted)", self-report "Said they posted (unverified)"), rating bars, daily bars, top topics; period and location selectors via GET params. Use plain HTML/CSS bars, no chart library.

- [ ] Tests: counts per funnel stage from seeded data; other tenant → NOT_FOUND; days window excludes older rows; daily zero-filled length = days; location filter.
- [ ] Fail → implement → pass → commit `feat: owner analytics`.

### Task 6: QR screens (admin batches and print, owner assignment)

**Files:** Create `src/lib/qr-image.ts`, `src/app/admin/layout.tsx` (platform admin only, else 404), `src/app/admin/qr/page.tsx`, `src/app/admin/qr/[batchId]/print/page.tsx`, `src/app/admin/qr/actions.ts`, `src/app/dashboard/[businessId]/qr/page.tsx`, `qr/actions.ts`, `src/app/api/qr/[code]/route.ts` (PNG/SVG download for members); Modify `src/server/qr.ts` (add `listBatches(admin)`, `getBatchCodes(admin, batchId)`, audit rows); Test extend `tests/qr.test.ts`.

**Produces:** `qrSvg(url: string): Promise<string>` and `qrPng(url: string): Promise<Buffer>` (error correction M, margin 2); `listBatches(adminId): Promise<{id, name, quantity, createdAt, allocatedTo: string | null, assigned: number}[]>`; `getBatchCodes(adminId, batchId): Promise<{code, url}[]>`.

Print page: A4 grid, 3×4 cards per page, each card QR SVG + short code text + "Scan to share feedback", `@media print` CSS, no nav. Owner QR page: allocated codes with status, target (location name or link), scans, actions Assign to location / Link / Pause / Activate, Download PNG / SVG. Staff sees read-only list.

- [ ] Tests: non-admin `listBatches`/`getBatchCodes` → FORBIDDEN; batch create and allocate write `admin_audit` rows; `qrSvg` output contains `<svg`; download route rejects non-members (404).
- [ ] Fail → implement → pass; Playwright: admin creates batch of 12, opens print page (screenshot), allocates to business; owner assigns one to a location and scanning `/q/CODE` redirects to `/l/slug`. Commit `feat: qr batch, print and assignment screens`.

### Task 7: Plans, entitlements and manual payments

**Files:** Create `src/lib/plans.ts`, `src/server/billing.ts`, `src/app/dashboard/[businessId]/plan/page.tsx`, `src/components/plan-banner.tsx`; Modify `createBusinessWithOwner` (insert trial subscription, `period_end = now + 14 days`), `createLocation` (enforce `maxLocations`), `createDraft` (no `aiDrafts` → `unavailable` before reserving an attempt), `notifyNewFeedback` (needs `emailAlerts`), dashboard layout (banner); Test `tests/billing.test.ts`.

**Produces:**
- `PLANS: Record<PlanCode, { name: string; priceInr: number; maxLocations: number; aiDrafts: boolean; emailAlerts: boolean }>` with the values in Global Constraints.
- `getEntitlements(businessId, now = new Date()): Promise<{ plan: PlanCode; state: 'trial'|'active'|'grace'|'lapsed'|'suspended'; maxLocations; aiDrafts; emailAlerts; periodEnd: Date }>` — trial uses growth limits; `grace` = within 7 days after period end (full features + banner); `lapsed`/`suspended` → aiDrafts false, emailAlerts false, maxLocations = current plan's.
- `recordPayment(adminId, businessId, { plan, months 1–12, amountInr, note }): Promise<{ periodEnd: Date }>` — extends from max(now, current period_end); sets status active; payments + audit rows.
- `getPlanForUser(userId, businessId)` for the plan page (any member; amounts visible to owner only).

- [ ] Tests: new business → trial, growth entitlements, period end +14d; day 15 → grace, day 22 → lapsed; lapsed → `createDraft` unavailable, generator not called, private `saveFeedback` still works; starter → second location INVALID with upgrade message; pro → 10 allowed; `recordPayment` by non-admin → FORBIDDEN; payment extends from current period end when still active.
- [ ] Fail → implement → pass → commit `feat: plans, entitlements and manual payments`.

### Task 8: Platform admin tenants view and suspension

**Files:** Create `src/server/admin.ts`, `src/app/admin/page.tsx`, `src/app/admin/businesses/[businessId]/page.tsx`, `src/app/admin/actions.ts`; Modify `getPublicLocation` and `resolveQr` (suspended → null / inactive); Test `tests/admin.test.ts`.

**Produces:** `listTenants(adminId): Promise<{ id, name, ownerEmail, plan, state, periodEnd, locations, feedback30d, drafts30d, scans30d }[]>`; `setSuspended(adminId, businessId, suspended: boolean, reason: string)` (audit row); `getTenantDetail(adminId, businessId)` (adds payments and recent audit). Admin business page has Record payment form and Suspend/Unsuspend.

- [ ] Tests: non-admin → FORBIDDEN on all three; suspended → `getPublicLocation` null and `resolveQr` inactive; unsuspend restores; audit rows written.
- [ ] Fail → implement → pass → commit `feat: platform admin tenants and suspension`.

### Task 9: Verification

- [ ] `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` all clean; Playwright pass over inbox, analytics, QR print, plan page at 390×844; final review by a fresh reviewer; fix Critical/Important with tests.

**Out of scope (step 4):** Razorpay checkout (unless chosen now), team invites (Pro "team access"), owner-defined urgent keywords, WhatsApp, digests, data-retention job, deploy to Vercel + Neon.
