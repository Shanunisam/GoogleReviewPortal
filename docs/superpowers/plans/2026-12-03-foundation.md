# Foundation (Step 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployable Next.js app where an owner can sign up, create a business and locations with a validated Google review URL, and where every printed QR is a dynamic short code that redirects through `/q/[code]`.

**Architecture:** Single Next.js 16 App Router app (server actions + route handlers, no separate API). PostgreSQL via Drizzle ORM. All tenant data access goes through service functions in `src/server/` that take the acting `userId` and check membership before touching rows; pages never query tables directly. Dynamic QR codes are their own table with a nullable target, so codes can exist unassigned and be re-pointed without reprinting.

**Tech Stack:** Next.js 16.5, React 19, TypeScript (strict), Tailwind CSS 4, Drizzle ORM 0.45 + `postgres` driver, Better Auth 1.7 (email + password), Zod 4, `qrcode` 1.5, Vitest 5. Prod DB: Neon Postgres. Host: Vercel.

**Spec:** `docs/specs/prd.md` plus the owner's decision (2026-12-03) that every QR is dynamic: QR encodes `{APP_URL}/q/{code}`; codes can be printed unassigned in bulk, scanned, then attached to a location or any URL; can be re-pointed, paused, retired.

## Global Constraints

- Next.js alone (no .NET backend), PostgreSQL.
- Every table holding tenant data carries `business_id`; every service read/write checks the caller's membership in that business.
- No customer login on public pages (PRD §19.4).
- Google review URL must be `https:` and on an allowed Google host (§19.2).
- QR codes: 8 chars, alphabet `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0/O/1/I/L), stored uppercase, matched case-insensitively.
- Do not store customer IP addresses on scans (§14 privacy).
- Roles: `owner | manager | staff`; platform admin is `users.is_platform_admin`.

## Review Focus

1. A logged-in owner of business A passes business B's id/location id in a form → must get "not found", never B's data. (Task 5 tests.)
2. An owner tries to attach a QR already active on another business → refused with `QR_ALREADY_ASSIGNED`. (Task 7 tests.)
3. Owner pastes a review URL with spaces, `http://`, or a lookalike host (`google.com.evil.io`) → trimmed/rejected correctly. (Task 4 tests.)
4. Customer types a QR code in lowercase or scans a retired/paused/unknown code → lowercase resolves; others show the friendly inactive page, never a 500. (Tasks 7, 8 tests.)
5. Owner submits a bare Place ID (`ChIJ...`) instead of a URL → converted to the official write-review URL. (Task 4 test.)

---

## File Structure

```
src/
  env.ts                      # zod-validated env
  db/schema.ts                # drizzle tables (app + auth)
  db/client.ts                # db singleton
  lib/auth.ts                 # Better Auth server config
  lib/auth-client.ts          # Better Auth React client
  lib/session.ts              # requireUser(), getUser()
  lib/google-review-url.ts    # validateGoogleReviewUrl()
  lib/qr-code.ts              # generateQrCode(), normalizeQrCode(), qrUrl()
  server/errors.ts            # AppError + codes
  server/businesses.ts        # business/location services (tenant-scoped)
  server/qr.ts                # dynamic QR services
  app/(auth)/sign-up/page.tsx, sign-in/page.tsx
  app/api/auth/[...all]/route.ts
  app/dashboard/...           # business + location setup UI
  app/q/[code]/route.ts       # dynamic QR redirect
  app/qr-inactive/page.tsx
  app/l/[slug]/page.tsx       # placeholder landing (built in step 2)
tests/
  setup/db.ts                 # test DB reset helper
  *.test.ts
drizzle/                      # generated migrations
```

### Task 1: Scaffold app and tooling

**Files:** Create `package.json`, `tsconfig.json`, `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/env.ts`, `vitest.config.ts`, `drizzle.config.ts`, `.env.example`; Test: `tests/env.test.ts`

**Interfaces:** Produces `env: { DATABASE_URL: string; BETTER_AUTH_SECRET: string; APP_URL: string }` from `src/env.ts` (`parseEnv(source: Record<string,string|undefined>)` exported for tests).

- [ ] Step 1: Test `parseEnv` throws when `DATABASE_URL` missing and returns `APP_URL` without trailing slash.
- [ ] Step 2: Run `npx vitest run tests/env.test.ts` → FAIL.
- [ ] Step 3: Implement with zod; `APP_URL` default `http://localhost:3000`.
- [ ] Step 4: Run → PASS; `npx tsc --noEmit` clean.
- [ ] Step 5: Commit `chore: scaffold next app and tooling`.

### Task 2: Database schema, migrations, test harness

**Files:** Create `src/db/schema.ts`, `src/db/client.ts`, `tests/setup/db.ts`, `drizzle/*`; Test `tests/schema.test.ts`

**Interfaces:** Tables (snake_case columns, uuid PKs, `created_at`/`updated_at`):
- Auth (Better Auth shape): `user` (+ `is_platform_admin boolean default false`), `session`, `account`, `verification`.
- `businesses(id, name, slug unique, category, created_by)`.
- `memberships(user_id, business_id, role)` unique (user_id, business_id).
- `locations(id, business_id fk, name, slug unique, address, google_review_url, is_active)`.
- `qr_codes(id, code unique, batch_id, business_id null, location_id null, target_url null, status enum unassigned|active|paused|retired, label, assigned_at)`.
- `qr_batches(id, name, quantity, created_by)`.
- `qr_scans(id, qr_code_id fk, scanned_at, user_agent varchar(300))`.
- Produces `db` from `src/db/client.ts`; `resetDb(): Promise<void>` in `tests/setup/db.ts` (truncates all tables).

- [ ] Step 1: Test that after `resetDb()` an insert into `businesses` + `locations` round-trips and a duplicate `qr_codes.code` throws.
- [ ] Step 2: Run → FAIL.
- [ ] Step 3: Write schema, `npx drizzle-kit generate`, apply with `drizzle-kit migrate` against `TEST_DATABASE_URL` in Vitest global setup.
- [ ] Step 4: Run → PASS.
- [ ] Step 5: Commit `feat: database schema and migrations`.

### Task 3: Authentication

**Files:** Create `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/session.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/(auth)/sign-up/page.tsx`, `src/app/(auth)/sign-in/page.tsx`; Test `tests/auth.test.ts`

**Interfaces:** `auth` (Better Auth instance, drizzle adapter, emailAndPassword enabled, min password 8). `getUser(): Promise<User|null>`, `requireUser(): Promise<User>` (redirects to `/sign-in`).

- [ ] Step 1: Test `auth.api.signUpEmail` then `auth.api.signInEmail` with same creds returns a session; wrong password rejects.
- [ ] Step 2–4: Run fail → implement → pass.
- [ ] Step 5: Commit `feat: email/password auth`.

### Task 4: Google review URL validation

**Files:** Create `src/lib/google-review-url.ts`; Test `tests/google-review-url.test.ts`

**Interfaces:** `validateGoogleReviewUrl(input: string): { ok: true; url: string } | { ok: false; error: string }`.
Allowed: `https://search.google.com/local/writereview?placeid=…`, `https://g.page/r/…/review`, `https://www.google.com/maps/…`, `https://maps.google.com/…`, `https://maps.app.goo.gl/…`, `https://g.co/kgs/…`. Bare Place ID matching `/^ChIJ[\w-]{10,}$/` → `https://search.google.com/local/writereview?placeid=<id>`.

- [ ] Step 1: Tests: each allowed form ok; `"  https://g.page/r/abc/review  "` trimmed; `http://g.page/...` rejected; `https://google.com.evil.io/x` rejected; `ChIJN1t_tDeuEmsRUsoyG83frY4` converted; empty rejected.
- [ ] Step 2–4: fail → implement with `new URL()` and exact hostname match → pass.
- [ ] Step 5: Commit `feat: google review url validation`.

### Task 5: Tenant-scoped business and location services

**Files:** Create `src/server/errors.ts`, `src/server/businesses.ts`; Test `tests/businesses.test.ts`

**Interfaces:**
- `class AppError extends Error { code: 'NOT_FOUND'|'FORBIDDEN'|'INVALID'|'QR_ALREADY_ASSIGNED'|'QR_NOT_ASSIGNABLE' }`
- `createBusinessWithOwner(userId, { name, category }): Promise<Business>` (membership role owner, unique slug)
- `listBusinessesForUser(userId): Promise<Business[]>`
- `getBusinessForUser(userId, businessId): Promise<Business>` (NOT_FOUND if no membership)
- `createLocation(userId, businessId, { name, address?, googleReviewUrl }): Promise<Location>` (validates URL via Task 4; requires owner|manager)
- `updateLocation(userId, locationId, patch): Promise<Location>`
- `listLocations(userId, businessId): Promise<Location[]>`

- [ ] Step 1: Tests: owner creates business+location; user B gets NOT_FOUND on A's `getBusinessForUser`, `createLocation`, `updateLocation`; staff gets FORBIDDEN on `createLocation`; invalid URL → INVALID.
- [ ] Step 2–4: fail → implement → pass.
- [ ] Step 5: Commit `feat: tenant-scoped business and location services`.

### Task 6: Dashboard setup UI

**Files:** Create `src/app/dashboard/layout.tsx`, `page.tsx`, `new-business/page.tsx`, `[businessId]/page.tsx`, `[businessId]/locations/new/page.tsx`, `[businessId]/locations/[locationId]/page.tsx`, `src/app/dashboard/actions.ts`

**Interfaces:** Server actions call Task 5 services with `requireUser().id`; errors render inline. Uses only Task 5 functions.

- [ ] Step 1: Build pages (mobile-first, Tailwind). First login with no business → redirect to `new-business`.
- [ ] Step 2: `npm run build` passes; manual check via Playwright: sign up → create business → add location with bad URL shows error, good URL saves.
- [ ] Step 3: Commit `feat: dashboard business and location setup`.

### Task 7: Dynamic QR services

**Files:** Create `src/lib/qr-code.ts`, `src/server/qr.ts`; Test `tests/qr.test.ts`

**Interfaces:**
- `generateQrCode(): string` (8 chars, alphabet above, `crypto.randomInt`); `normalizeQrCode(s): string|null` (trim, uppercase, validate); `qrUrl(code): string` → `${APP_URL}/q/${code}`.
- `createQrBatch(adminUserId, { name, quantity }): Promise<{ batchId; codes: string[] }>` (platform admin only; quantity 1–1000; retries on unique collision)
- `assignQr(userId, code, { locationId } | { businessId, targetUrl }): Promise<QrCode>` (unassigned → active; already active on same business → re-point; on other business → QR_ALREADY_ASSIGNED; retired → QR_NOT_ASSIGNABLE)
- `setQrStatus(userId, code, 'active'|'paused'|'retired')`
- `listQrCodes(userId, businessId): Promise<QrCode[]>`
- `resolveQr(code: string, userAgent?: string): Promise<{ kind: 'redirect'; to: string } | { kind: 'inactive'; reason: 'unknown'|'unassigned'|'paused'|'retired' }>` (logs a scan only for known codes)

- [ ] Step 1: Tests: batch of 50 gives 50 unique valid codes; non-admin batch → FORBIDDEN; assign → resolve redirects to `/l/{slug}?qr={code}`; external target redirects to that URL; lowercase code resolves; other-tenant assign → QR_ALREADY_ASSIGNED; paused/retired/unknown → inactive with reason; scan row written once per resolve of known code.
- [ ] Step 2–4: fail → implement → pass.
- [ ] Step 5: Commit `feat: dynamic qr codes`.

### Task 8: QR redirect route and pages

**Files:** Create `src/app/q/[code]/route.ts`, `src/app/qr-inactive/page.tsx`, `src/app/l/[slug]/page.tsx`; Test `tests/q-route.test.ts`

**Interfaces:** `GET /q/[code]` → 307 to `resolveQr` target, or 307 to `/qr-inactive?reason=…`. Response `Cache-Control: no-store`.

- [ ] Step 1: Test calling the route's `GET` with a Request: active → 307 Location matches; unknown → `/qr-inactive?reason=unknown`; header no-store.
- [ ] Step 2–4: fail → implement → pass.
- [ ] Step 5: Commit `feat: qr redirect route`.

### Task 9: Verification

- [ ] Run `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` → all clean.
- [ ] Commit any fixes.
