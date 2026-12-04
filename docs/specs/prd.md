# PRD --- BrokenLogix AI Review Assistant

**Document status:** Draft v1.0\
**Product type:** Multi-tenant SaaS\
**Initial market:** Kerala, India\
**Working product name:** BrokenLogix AI Review Assistant\
**Owner:** BrokenLogix\
**Date:** 2 December 2026

------------------------------------------------------------------------

## 1. Product overview

BrokenLogix AI Review Assistant helps businesses collect genuine
customer feedback, help customers express their real experiences
clearly, and make it easy for them to continue to the business's Google
review flow.

A customer scans a business-specific QR code, shares feedback on a
mobile-friendly page, optionally receives an AI-assisted draft based
only on the details they supplied, and chooses whether to copy that
draft and open Google. The customer remains in control and must
personally review, edit, and publish anything on Google.

The product also gives business owners a private feedback inbox, issue
categorisation, sentiment summaries, and notifications so they can
identify and address service problems.

### Core product promise

**Make it easier for genuine customers to share honest feedback and help
businesses learn from it.**

### Important product boundary

The product must not: - Automatically publish Google reviews. - Pretend
that Google supports a public API for creating customer reviews. -
Guarantee that a generated review will be prefilled in Google's review
composer. - Send only positive-feedback customers to Google while
diverting negative-feedback customers elsewhere. - Generate invented
experiences, claims, ratings, keywords, or recommendations. - Offer
rewards, discounts, gifts, or other incentives in exchange for Google
reviews.

Google controls its review interface. The supported baseline is to open
the business's official Google review link. The product may copy
customer-approved draft text to the clipboard after a clear user action,
but the customer may still need to paste it manually.

------------------------------------------------------------------------

## 2. Problem statement

Many local businesses ask customers to leave Google reviews using a
printed QR code. Customers often do not complete the process because: -
They are unsure what to write. - They do not want to spend time
composing a review. - They may have feedback but no convenient private
channel to share it. - Owners have limited visibility into recurring
customer complaints. - Review collection and feedback follow-up are
managed manually.

Businesses need a neutral, easy-to-use feedback experience that does not
manipulate review outcomes or violate platform policies.

------------------------------------------------------------------------

## 3. Goals and success criteria

### 3.1 Product goals

1.  Let a customer submit feedback in under one minute.
2.  Help customers turn their own factual input into a clear, natural
    review draft.
3.  Make the transition to the business's Google review flow simple.
4.  Give every customer the same opportunity to visit Google, regardless
    of sentiment or rating.
5.  Capture private feedback with the customer's knowledge and consent.
6.  Help owners identify recurring service issues and respond
    appropriately.
7.  Provide a repeatable SaaS platform for multiple businesses and
    locations.

### 3.2 MVP success metrics

Initial targets; validate and adjust after pilot data.

  -----------------------------------------------------------------------
  Metric                                                   Initial target
  ------------------------------ ----------------------------------------
  QR landing page load on a                               Under 3 seconds
  typical mobile connection      

  Feedback flow completion time                          Under 60 seconds

  Feedback form completion rate                             60% or higher

  AI draft generation success                               95% or higher
  rate                           

  Google-link handoff success                               98% or higher

  Customer feedback records                                 99% or higher
  successfully stored            

  Critical data-loss incidents                                       Zero

  Business owner weekly active                    60% of pilot businesses
  usage                          
  -----------------------------------------------------------------------

Do not define success as a higher average Google rating or a higher
proportion of positive reviews. Track genuine engagement and operational
improvement instead.

------------------------------------------------------------------------

## 4. Users and roles

### 4.1 Customer

A person who has interacted with the business and scans its QR code.

Needs: - A fast, mobile-first page. - A clear choice to share private
feedback. - Optional help drafting a review. - Control over the final
wording. - A clear explanation before leaving the page for Google.

### 4.2 Business owner / manager

Needs: - A simple dashboard. - Feedback history and filters. - Alerts
for issues requiring attention. - Review-link and QR management. -
Location-level reporting. - Ability to respond to private feedback.

### 4.3 Business staff

Optional role for MVP or shortly after MVP: - View assigned feedback. -
Add internal notes. - Update follow-up status. - No access to billing or
organisation settings unless authorised.

### 4.4 BrokenLogix platform administrator

Needs: - Manage tenants and subscriptions. - View system health and
usage. - Suspend abusive accounts. - Manage support requests. - Audit
administrative actions.

------------------------------------------------------------------------

## 5. MVP scope

### In scope

-   Multi-tenant business registration and login.
-   Business profile and location configuration.
-   Google review URL storage and validation.
-   QR code generation for each business/location.
-   Mobile customer feedback page with rating-first interaction.
-   1-to-5-star experience rating.
-   Business-category keyword suggestions shown after rating, worded to match the rating chosen (see 6.2).
-   Written feedback input.
-   Rating-based owner priority alerts for service recovery, without review gating.
-   AI-assisted review drafting based only on customer-provided facts.
-   Customer edit/approve step.
-   Copy-to-clipboard action.
-   Open Google review link action.
-   Private feedback submission and consent.
-   Owner dashboard and feedback inbox with rating filters and priority flags.
-   Category-specific keyword/tag configuration.
-   Basic sentiment and topic categorisation.
-   Email notifications for new feedback.
-   Basic analytics.
-   Subscription-ready architecture.

### Out of scope for MVP

-   Direct Google review creation or publishing.
-   Guaranteed prefilled Google review composer.
-   Browser automation to manipulate Google Maps or Google accounts.
-   Incentivised review campaigns.
-   Rating-based review gating or selective Google redirection.
-   Automatic replies to Google reviews.
-   WhatsApp automation and complex CRM integrations.
-   Native iOS or Android applications.
-   Advanced multi-branch franchise analytics.
-   Customer identity verification.
-   Public customer review hosting.

------------------------------------------------------------------------

## 6. Customer experience and functional requirements

### 6.1 QR scan and landing page

**Flow** 1. Customer scans a location-specific QR code. 2. Browser opens
a unique public URL, for example:
`https://reviews.brokenlogix.com/b/{business-slug}/{location-slug}` 3.
Page displays the business name, logo, and a short neutral prompt. 4.
Customer can continue without creating an account.

**Requirements** - Mobile-first responsive design. - Fast loading on
common Android and iPhone browsers. - Business branding (logo, primary
colour, display name). - No login required for customers. - Accessible
text contrast and touch targets. - QR codes must be revocable and
replaceable. - QR URL must not expose internal database IDs or secrets.

### 6.2 Feedback collection and rating-first flow

The customer starts by selecting an honest star rating for their experience. The rating is a feedback signal, not a mechanism for deciding who is allowed to leave a Google review.

**Customer flow**
1. Customer scans the QR code and opens the business-branded page.
2. The page asks: **How would you rate your experience?**
3. Customer selects 1 to 5 stars.
4. The page displays experience topics relevant to that business category. Under each topic, the phrase shown matches the star rating the customer chose (for example Cleanliness: 5 stars "Spotless", 4 "Neatly cleaned", 3 "Clean, but needs improvement", 2 "Needs cleaning", 1 "Very dirty"), in English and Malayalam.
5. Customer may select one, several, or none of the tags and may add written comments.
6. The AI assistant can create an editable draft from the rating, selected tags, and customer-written details.
7. The customer can choose to continue to Google or submit private feedback. Both options remain available regardless of rating.

**Keyword/tag examples**
- Restaurant: food quality, portion size, staff service, waiting time, cleanliness, ambience, parking facility, value for money.
- Salon: service quality, staff behaviour, cleanliness, waiting time, pricing, appointment experience.
- Retail: product quality, staff assistance, product availability, pricing, checkout experience.

The same complete set of topics must be available for every star rating. Do not preselect any topic. The phrase under each topic is graded to the rating the customer already chose, so it must be an honest description of that level (never stronger or weaker than the rating, never a topic offered only to high or only to low ratings). The customer may pick any topics, none, or edit the text freely. Phrases must not tell the customer which rating to give; the rating is always chosen first and changing it only changes the wording shown. Phrases are fixed per business type and language in MVP; owner-editable phrases are a later option.

**Rating handling**
- All five rating values use the same core set of tag categories and the same public-review/private-feedback choices.
- The interface may adapt neutral follow-up wording to understand the customer's experience, but must not make the Google option harder to find or remove it for lower ratings.
- For 1- and 2-star feedback, the system may ask what went wrong and whether the customer wants the business to contact them.
- For 4- and 5-star feedback, the system may ask what they appreciated.
- These follow-up prompts are optional and must not change the customer's access to Google.

**Privacy requirement:** Clearly explain what is submitted privately to the business and what the customer chooses to copy into a public Google review. Private feedback must never be sent to Google without the customer's explicit action. Collect contact details only when needed and with explicit consent.

### 6.3 AI review assistant and humanised draft generation

The AI assistant turns the customer's own rating, selected experience tags, and written comments into a natural, readable review draft. Drafts should vary naturally between customers; do not use one fixed template with only the business name or keywords swapped.

**Inputs**
- Selected star rating (1 to 5).
- Customer-selected experience tags (zero or more).
- Customer's own written comments (optional, but meaningful details are required before generating a substantive review).
- Optional tone: natural, concise, or detailed.
- Optional language: English or Malayalam for MVP; add Manglish only after quality testing.

**Draft-generation rules**
- Use only the rating, tags, and facts supplied by the customer.
- Include selected tags naturally where they fit; do not force every selected tag into the draft if doing so makes it awkward or implies facts the customer did not confirm.
- Generate varied sentence structures and phrasing while preserving the customer's actual meaning.
- Never invent product details, staff names, events, facilities, service quality, or outcomes.
- Do not turn a low rating into positive praise or turn a high rating into an exaggerated endorsement.
- Preserve criticism and mixed experiences.
- Do not add search keywords or promotional claims just to influence local search ranking.
- Do not generate a detailed review from a star rating alone. If the customer selects only a rating and no meaningful tags/comments, ask for one or two details or offer a short neutral draft that does not invent an experience.
- Show the generated text as an editable AI suggestion.
- The customer must approve or edit the draft before copying or continuing to Google.
- Do not automatically post the draft.

**Rating-consistency examples**

A 5-star customer selects “tasty food” and “friendly staff”. The draft may say: “The food was really tasty and the staff were friendly. I had a great experience.”

A 3-star customer selects “good food” and “long waiting time”. The draft should preserve both points: “The food was good, although the waiting time was longer than I expected.”

A 1-star customer selects “slow service” and writes “my order arrived cold”. The draft must preserve the complaint: “The service was slow and my order arrived cold. Overall, I was disappointed.”

These are illustrative examples, not fixed templates. The AI must not claim a customer experienced parking, ambience, cleanliness, or any other attribute unless the customer selected or described it.

### 6.4 Google review handoff

**Desired experience** 1. Customer reviews the AI draft. 2. Customer
edits or accepts it. 3. Customer taps **Copy review and continue to
Google**. 4. The application copies the approved text to the clipboard
where browser permissions and platform behaviour allow. 5. The
application opens the configured official Google review URL. 6. Customer
signs into Google if required, pastes the text if it was not prefilled,
and personally publishes the review.

**Critical implementation constraint** - Google review links do not
provide a supported, dependable parameter for pre-populating review
text. - Do not claim that the review composer will always contain the
draft. - Clipboard access generally requires a user gesture and may be
denied by the browser. - If clipboard copy fails, show the text with a
**Copy** button and clear instructions. - Do not attempt to automate the
Google UI, submit forms, or use a customer's Google session.

**Fallback UX** Display: \> Your review is ready. We copied it if your
browser allowed it. Google will open next. If the text isn't already
there, paste it into the review box and publish when you're ready.

Provide: - Copy review button. - Open Google button. - Optional "I have
posted my review" self-report button (analytics only; do not treat as
verified Google publication).

### 6.5 Private feedback

Customers may send feedback privately to the business.

Requirements: - Clearly distinguish private feedback from a public
Google review. - Let customers submit private feedback whether it is
positive, neutral, or negative. - Collect contact details only when
needed and with explicit consent. - Provide a confirmation screen. -
Store submission time, location, and source QR. - Allow the business to
mark feedback as new, in progress, resolved, or closed. - Allow internal
notes visible only to authorised business users.

### 6.6 Business dashboard

MVP dashboard sections:

**Overview** - Total feedback received. - Feedback volume by date. -
Rating distribution, if rating is enabled. - Sentiment/topic summary. -
Open issues requiring follow-up.

**Feedback inbox** - List of feedback records. - Filters: date,
location, rating, sentiment, topic, status. - Search feedback text. -
Feedback detail view. - Internal notes. - Status updates.

**Review setup** - Business name and logo. - Location details. - Google
review URL. - QR code preview and download. - QR code status.

**Team and account** - Owner profile. - Team members (basic). - Password
reset. - Subscription and billing status (can be manual for pilot).

### 6.7 Notifications

MVP: - Email notification for new private feedback. - Configurable
notification recipients. - Optional alert for feedback marked urgent by
rules or owner-defined keywords.

Later: - WhatsApp Cloud API notifications. - Daily/weekly digest. -
Assignment and escalation rules.

Notifications must avoid including sensitive customer information
unnecessarily. Prefer a secure dashboard link over full feedback text in
email.

### 6.8 Analytics

Track: - QR scans / landing page visits. - Feedback form starts. -
Feedback submissions. - AI draft requests and successful generations. -
Copy button clicks. - Google handoff clicks. - Private feedback
submissions. - Customer self-reported review completion (unverified).

Do not label a Google handoff click as a published review. Do not claim
that Google reviews were generated by the platform unless independently
and lawfully verified through an available supported source.

------------------------------------------------------------------------

## 7. User journeys

### Journey A --- Customer rates experience and creates a review draft

1. Scan QR and view the business-branded landing page.
2. Select an honest rating from 1 to 5 stars.
3. View the business-category experience tags.
4. Select any tags that accurately describe the experience and add optional comments.
5. Request an AI draft.
6. Review and edit the draft; confirm that it accurately reflects the customer's experience.
7. Choose either **Copy review and continue to Google** or **Send private feedback**. Both choices remain available for every rating.
8. If the customer chooses Google, copy the approved text where supported and open the official Google review URL.
9. Customer pastes if necessary and personally submits the review.

### Journey B --- Low-rating service recovery

1. Customer follows the same QR and rating-first flow.
2. If the customer selects 1 or 2 stars, show an optional, neutral follow-up asking what went wrong and whether they want the business to contact them.
3. Customer may submit private feedback and optionally provide contact details with consent.
4. The feedback is added to the owner's dashboard and marked **Needs attention** by default for 1- and 2-star submissions.
5. The owner receives an alert, reviews the issue, and can assign it, add internal notes, contact the customer where consent exists, and mark it resolved.
6. The Google review option remains available to that customer exactly as it is to customers who selected 3, 4, or 5 stars.

### Journey C --- Owner manages feedback

1.  Sign in.
2.  View dashboard summary.
3.  Open feedback inbox.
4.  Filter or inspect an issue.
5.  Add internal note or assign status.
6.  Contact the customer only if they supplied details and consented.
7.  Mark the issue resolved.

------------------------------------------------------------------------

## 8. UX and content guidelines

### Tone

-   Neutral, respectful, concise.
-   Never pressure customers to leave a positive review.
-   Never suggest that a customer should change a low rating.
-   Make public Google review and private feedback choices clear.

### Suggested landing page copy

**Heading:** How was your experience?

**Supporting text:** Your honest feedback helps this business understand
what is working and what can be improved.

**Actions:** - Share feedback privately - Write a Google review

The AI assistant may appear as an optional aid after the customer
provides their own experience details.

### Suggested review handoff copy

**Heading:** Your review draft is ready

Please read it and make any changes so it accurately reflects your
experience. You can copy it and continue to Google to publish it
yourself.

**Button:** Copy review and continue to Google

------------------------------------------------------------------------

## 9. Business rules and compliance requirements

1.  Every customer receives the same Google review opportunity.
2.  Do not route customers based on positive/negative rating or
    sentiment.
3.  Do not suppress negative feedback from the Google review option.
4.  Do not offer incentives for Google reviews.
5.  Do not fabricate reviews or customer experiences.
6.  AI drafts must remain editable and customer-approved.
7.  The customer, not BrokenLogix, publishes the Google review.
8.  Google review URLs must be supplied or verified by the business.
9.  Do not scrape Google Maps or automate interactions with Google's
    review UI.
10. Follow Google's current Business Profile and Maps user-contributed
    content policies before launch; have a compliance review when the
    product or platform rules change.
11. Obtain appropriate consent for personal data collection and follow
    applicable Indian privacy and data-protection requirements.
12. Define data retention, deletion, access control, and breach-response
    processes before production launch.
13. Rating-based service-recovery alerts are allowed, provided they do
    not hide, delay, or remove the Google review option.
14. Keyword suggestions are experience topics with phrases graded to the
    selected rating. They must be honest to that rating, must not be
    preselected, and must not be framed to solicit a positive review.
15. AI-generated wording must preserve the selected rating's sentiment
    and the customer's stated positive and negative points.

This PRD is a product specification, not legal advice. Compliance
requirements must be reviewed before commercial release.

------------------------------------------------------------------------

## 10. Technical architecture

### Recommended MVP stack

  -----------------------------------------------------------------------
  Layer                   Recommendation          Reason
  ----------------------- ----------------------- -----------------------
  Customer web app        Next.js + TypeScript    SEO-friendly public
                                                  pages and responsive UI

  Owner dashboard         Next.js + TypeScript    Shared frontend and
                                                  component system

  Backend API             .NET 8 Web API or       Choose one primary
                          Next.js server routes   backend for MVP

  Database                PostgreSQL              Relational multi-tenant
                                                  data

  ORM                     EF Core (if .NET) or    Data access and
                          Prisma (if Node)        migrations

  AI                      LLM API behind an       Drafting and
                          abstraction layer       classification

  QR generation           Server-side QR library  Stable
                                                  location-specific QR
                                                  codes

  Hosting                 Cloudflare + VPS /      Cost-conscious
                          managed app hosting     deployment

  File storage            S3-compatible object    Logos and exported QR
                          storage                 assets

  Email                   Transactional email     Owner notifications
                          provider                

  Monitoring              Structured logs + error Operational visibility
                          monitoring              
  -----------------------------------------------------------------------

Given BrokenLogix's existing .NET and PostgreSQL experience, a practical
option is **Next.js frontend + .NET 8 API + PostgreSQL**. Keep the
architecture modular, but avoid microservices in the MVP.

### High-level architecture

``` text
Customer mobile browser
        |
        v
QR landing page (Next.js)
        |
        v
Backend API (.NET 8)
   |        |         |
   v        v         v
Postgres   AI API   Email provider
   |
   v
Owner dashboard (Next.js)

Google review handoff:
Customer browser -> official Google review URL
Customer manually reviews and publishes
```

### Multi-tenancy

Every business-owned record must be associated with a `business_id`.
Every query must enforce tenant access. Do not rely only on frontend
filtering.

Recommended approach: - Tenant-scoped repository/service methods. -
Authorisation checks on every API endpoint. - Database indexes on
`business_id`. - Audit logging for sensitive owner actions. - Consider
PostgreSQL row-level security as an additional defence, not a
replacement for application authorisation.

------------------------------------------------------------------------

## 11. Initial data model

### Businesses

-   `id` (UUID, primary key)
-   `name`
-   `slug`
-   `logo_url`
-   `brand_colour`
-   `timezone`
-   `status`
-   `created_at`
-   `updated_at`

### Locations

-   `id`
-   `business_id`
-   `name`
-   `address`
-   `google_review_url`
-   `public_slug`
-   `is_active`
-   `created_at`
-   `updated_at`

### Users

-   `id`
-   `email`
-   `password_hash` or external identity reference
-   `name`
-   `status`
-   `created_at`

### BusinessUserRoles

-   `id`
-   `business_id`
-   `user_id`
-   `role` (owner, manager, staff)
-   `created_at`

### FeedbackSessions

-   `id`
-   `business_id`
-   `location_id`
-   `qr_code_id`
-   `session_token_hash`
-   `started_at`
-   `completed_at`
-   `consent_version`

### FeedbackResponses

-   `id`
-   `business_id`
-   `location_id`
-   `session_id`
-   `rating` (nullable)
-   `positive_comment` (nullable)
-   `improvement_comment` (nullable)
-   `combined_feedback`
-   `sentiment` (nullable)
-   `topics` (JSON or related table)
-   `status`
-   `customer_name` (nullable)
-   `customer_contact` (nullable; encrypted where appropriate)
-   `contact_consent` (boolean)
-   `created_at`
-   `updated_at`

### FeedbackTags
- `id`
- `business_id` (nullable for platform defaults)
- `business_category`
- `label`
- `is_active`
- `display_order`
- `created_at`

### ReviewDrafts

-   `id`
-   `business_id`
-   `feedback_response_id`
-   `source_text`
-   `draft_text`
-   `language`
-   `tone`
-   `model_identifier`
-   `customer_approved_at` (nullable)
-   `copied_at` (nullable)
-   `created_at`

### QRCodeAssets

-   `id`
-   `business_id`
-   `location_id`
-   `public_url`
-   `asset_url` (nullable)
-   `status`
-   `created_at`

### Events

-   `id`
-   `business_id`
-   `location_id`
-   `session_id` (nullable)
-   `event_type`
-   `metadata` (JSON, allowlisted fields only)
-   `created_at`

### FeedbackNotes

-   `id`
-   `business_id`
-   `feedback_response_id`
-   `user_id`
-   `note`
-   `created_at`

### Notifications

-   `id`
-   `business_id`
-   `feedback_response_id`
-   `channel`
-   `recipient`
-   `status`
-   `sent_at`
-   `created_at`

### Subscriptions (can be simplified for pilot)

-   `id`
-   `business_id`
-   `plan_code`
-   `status`
-   `billing_period_start`
-   `billing_period_end`
-   `created_at`

------------------------------------------------------------------------

## 12. API outline

Example REST endpoints; final naming can change during implementation.

### Public endpoints

-   `GET /api/public/locations/{slug}` --- public business/location
    display data and Google review URL.
-   `POST /api/public/sessions` --- create feedback session.
-   `POST /api/public/feedback` --- submit private feedback.
-   `POST /api/public/review-drafts` --- request AI draft.
-   `POST /api/public/events` --- record allowlisted funnel events.

### Authenticated business endpoints

-   `GET /api/business/dashboard`
-   `GET /api/business/feedback`
-   `GET /api/business/feedback/{id}`
-   `PATCH /api/business/feedback/{id}/status`
-   `POST /api/business/feedback/{id}/notes`
-   `GET /api/business/locations`
-   `POST /api/business/locations`
-   `PATCH /api/business/locations/{id}`
-   `POST /api/business/locations/{id}/qr`
-   `GET /api/business/analytics`

### Platform admin endpoints

-   Tenant management.
-   Subscription management.
-   Abuse and audit review.
-   Operational health.

Do not expose internal notes, customer contact details, or
tenant-private information through public endpoints.

------------------------------------------------------------------------

## 13. AI implementation requirements

### Draft-generation prompt principles

The model must: - Rewrite, organise, and clarify only the customer's
supplied facts. - Preserve both positive and negative points. - Avoid
unsupported superlatives and promotional language. - Avoid keyword
stuffing. - Avoid asking for or adding sensitive personal data. - Return
a concise draft in the requested language. - Return a safe refusal or
ask for more detail if input is empty or too vague.

### Suggested structured output

``` json
{
  "draft": "The food was good and the staff were friendly. The waiting time was longer than expected.",
  "language": "en",
  "unsupported_claims_added": false,
  "needs_more_detail": false
}
```

Validate output server-side. Do not trust the model's
`unsupported_claims_added` field as proof; use prompt constraints and,
where appropriate, a separate validation pass. The customer remains the
final reviewer.

### Cost controls

-   Set input/output token limits.
-   Rate-limit draft generation by session and tenant.
-   Cache only where safe and appropriate; do not reuse one customer's
    review for another.
-   Log model usage and cost without retaining unnecessary personal
    data.
-   Add a per-plan usage allowance.

------------------------------------------------------------------------

## 14. Security, privacy, and reliability

-   HTTPS everywhere.
-   Secure password hashing or reputable identity provider.
-   Role-based access control.
-   Tenant isolation on every business endpoint.
-   Rate limits for public endpoints and AI generation.
-   CAPTCHA or abuse controls if QR endpoints are attacked.
-   Validate and sanitise all user input.
-   Protect against XSS, CSRF, SQL injection, SSRF, and insecure direct
    object references.
-   Encrypt sensitive contact data at rest where feasible.
-   Store only the minimum personal information needed.
-   Publish a privacy notice and retention policy.
-   Provide deletion/export workflows appropriate to applicable law.
-   Keep audit logs for owner/admin access and changes.
-   Backups with tested restore procedures.
-   Do not put customer feedback or contact details in public QR URLs.
-   Do not send raw feedback to third-party AI services without
    appropriate disclosure and contractual/privacy review.

------------------------------------------------------------------------

## 15. Non-functional requirements

  -----------------------------------------------------------------------
  Area                                Requirement
  ----------------------------------- -----------------------------------
  Availability                        Target 99.5% monthly for MVP

  Performance                         Public landing page p95 under 3
                                      seconds on normal mobile networks

  API latency                         p95 under 800 ms excluding AI
                                      generation

  AI response                         Target under 10 seconds; show
                                      loading and retry state

  Accessibility                       Keyboard-accessible controls and
                                      readable contrast

  Browser support                     Current and previous major iOS
                                      Safari and Android Chrome versions

  Data integrity                      Transactional persistence for
                                      feedback submissions

  Observability                       Centralised errors, structured
                                      logs, uptime checks

  Backup                              Daily database backup; test
                                      restoration before launch
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 16. Error states and edge cases

-   Invalid or disabled QR link: show a helpful unavailable page.
-   Google review URL missing: allow private feedback and tell the owner
    to configure the link; do not show a broken button.
-   AI provider unavailable: let the customer submit private feedback
    and continue without AI.
-   Empty or vague input: ask the customer for more detail rather than
    inventing a review.
-   Clipboard denied: show selectable text and a manual copy action.
-   Google app not installed: open the official web review URL in the
    browser.
-   Customer not signed into Google: Google may request sign-in; explain
    this is controlled by Google.
-   Customer closes Google before publishing: retain only permitted
    analytics; do not assume publication.
-   Duplicate submission: use session idempotency to prevent accidental
    duplicate feedback.
-   Network failure: preserve the draft locally where safe and allow
    retry.
-   Business changes its Google review URL: update the location
    configuration without reprinting the QR code.

------------------------------------------------------------------------

## 17. Pricing hypothesis

Initial pricing to test with Kerala SMBs; not validated market pricing.

  ------------------------------------------------------------------------
  Plan                              Indicative price Included
  --------------------- ---------------------------- ---------------------
  Starter                                 ₹499/month 1 location, QR,
                                                     feedback inbox, basic
                                                     analytics

  Growth                                  ₹999/month AI draft allowance,
                                                     topic analysis, email
                                                     alerts

  Pro                                   ₹1,999/month Multiple locations,
                                                     advanced analytics,
                                                     team access

  Setup                      ₹1,000--₹5,000 one-time Onboarding, QR
                                                     stand/design, profile
                                                     configuration
  ------------------------------------------------------------------------

Possible add-ons: - Physical QR stand. - Custom-branded QR display. -
Additional locations. - WhatsApp notifications. - Review response
assistance.

Do not charge customers per positive review or promise a rating
increase. Validate willingness to pay through paid pilots before
investing in complex features.

------------------------------------------------------------------------

## 18. Pilot launch plan

### Phase 1 --- Internal prototype

-   Build one business and one location.
-   Configure Google review URL.
-   Generate QR.
-   Test customer feedback and AI draft.
-   Verify copy-and-redirect behaviour on real devices.

### Phase 2 --- 3 to 5 business pilot

Choose a mix such as: - Restaurant or café. - Salon. - Retail or service
business.

For each pilot: - Configure profile and QR. - Train owner/staff. -
Observe customer completion. - Review feedback quality and dashboard
usefulness. - Record support issues and willingness to pay.

### Phase 3 --- Paid MVP

-   Fix pilot issues.
-   Add tenant onboarding and subscription controls.
-   Publish privacy policy and terms.
-   Add support and incident processes.
-   Start selling to a narrow business segment.

### Pilot duration

4 weeks is a reasonable initial test, with weekly reviews.

------------------------------------------------------------------------

## 19. Acceptance criteria

The MVP is ready for pilot when:

1.  An owner can register and configure a business and location.
2.  An owner can add and validate a Google review URL.
3.  The system generates a QR code that opens the correct location page.
4.  A customer can submit private feedback without logging in.
5.  A customer can request an AI draft from their own input.
6.  The AI draft does not knowingly introduce unsupported facts.
7.  The customer can edit the draft.
8.  A clear user action copies the draft where supported and opens the
    configured Google review URL.
9.  The UI clearly explains that the customer may need to paste the text
    and publish it themselves.
10. The system never claims that a review was published based only on a
    redirect or button click.
11. Google review access is not conditional on rating or sentiment.
12. The owner can view, filter, and update feedback status.
13. Tenant users cannot access another tenant's data.
14. Notifications are sent according to configured preferences.
15. Basic funnel analytics are available.
16. The flow works on tested iPhone Safari and Android Chrome devices,
    including clipboard-denied fallback.
17. The customer selects a 1-to-5-star rating before seeing category tags.
18. Every rating sees the same topics. Wording is graded to the rating
    chosen (positive at 5 stars, critical at 1 star) so it matches what
    the customer said. A rating never hides topics, the Google option, or
    private feedback.
19. AI drafts vary naturally while using only customer-provided ratings,
    tags, and comments.
20. A 1- or 2-star submission can trigger a **Needs attention** owner
    alert without restricting that customer's Google review option.
21. The Google review and private-feedback options are available
    regardless of the selected rating.

------------------------------------------------------------------------

## 20. Open decisions

Resolve before implementation: - Final product name and domain. -
English and Malayalam launch support; whether Manglish is required at
launch. - Whether rating is included in the initial customer form or
deferred. - Whether private feedback is mandatory, optional, or a
separate path. - Email provider and hosting environment. -
Authentication approach. - Exact AI provider and model. - Whether
billing is manual during pilot or integrated. - Data retention period
and customer deletion process. - Whether staff roles are required in
MVP. - Whether QR stands are sold, included, or supplied separately.

------------------------------------------------------------------------

## 21. Recommended build sequence

1.  Database schema, tenant model, authentication and authorisation.
2.  Business/location setup and Google review URL configuration.
3.  Public QR landing page.
4.  Feedback submission and private inbox.
5.  AI draft generation with strict factuality rules.
6.  Review preview, copy action and Google handoff.
7.  Owner dashboard, filters and status management.
8.  Email notifications and analytics.
9.  Security testing, device testing and pilot deployment.
10. Billing and multi-location enhancements after pilot validation.

**Product decision:** Build the reliable, policy-conscious feedback and
review-assistance workflow first. Treat automatic prefill into Google's
review composer as unsupported and do not make it an MVP dependency.
