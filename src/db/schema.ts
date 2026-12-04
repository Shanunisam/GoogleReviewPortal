import { relations } from "drizzle-orm";
import {
  boolean,
  jsonb,
  smallint,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
};

/* ---------- Better Auth tables (text ids, shape required by Better Auth) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  isPlatformAdmin: boolean("is_platform_admin").default(false).notNull(),
  ...timestamps,
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  ...timestamps,
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  ...timestamps,
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ...timestamps,
});

/* ---------- App tables ---------- */

export const roleEnum = pgEnum("membership_role", ["owner", "manager", "staff"]);
export const qrStatusEnum = pgEnum("qr_status", ["unassigned", "active", "paused", "retired"]);

export const businesses = pgTable("businesses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  category: varchar("category", { length: 60 }).notNull(),
  alertEmails: text("alert_emails").array().notNull().default([]),
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id),
  ...timestamps,
});

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    ...timestamps,
  },
  (t) => [uniqueIndex("memberships_user_business").on(t.userId, t.businessId)],
);

export const locations = pgTable(
  "locations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull().unique(),
    address: text("address"),
    googleReviewUrl: text("google_review_url").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    ...timestamps,
  },
  (t) => [index("locations_business").on(t.businessId)],
);

export const qrBatches = pgTable("qr_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 120 }).notNull(),
  quantity: integer("quantity").notNull(),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id),
  ...timestamps,
});

export const qrCodes = pgTable(
  "qr_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: varchar("code", { length: 16 }).notNull().unique(),
    batchId: uuid("batch_id").references(() => qrBatches.id, { onDelete: "set null" }),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
    locationId: uuid("location_id").references(() => locations.id, { onDelete: "set null" }),
    targetUrl: text("target_url"),
    status: qrStatusEnum("status").default("unassigned").notNull(),
    label: varchar("label", { length: 120 }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("qr_codes_business").on(t.businessId)],
);

export const qrScans = pgTable(
  "qr_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    qrCodeId: uuid("qr_code_id")
      .notNull()
      .references(() => qrCodes.id, { onDelete: "cascade" }),
    businessId: uuid("business_id"),
    scannedAt: timestamp("scanned_at", { withTimezone: true }).defaultNow().notNull(),
    userAgent: varchar("user_agent", { length: 300 }),
  },
  (t) => [index("qr_scans_code_time").on(t.qrCodeId, t.scannedAt), index("qr_scans_business_time").on(t.businessId, t.scannedAt)],
);

export const feedbackKindEnum = pgEnum("feedback_kind", ["private", "public"]);
export const feedbackStatusEnum = pgEnum("feedback_status", ["new", "in_progress", "resolved", "closed"]);

export const feedbackSessions = pgTable(
  "feedback_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    qrCodeId: uuid("qr_code_id").references(() => qrCodes.id, { onDelete: "set null" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    language: varchar("language", { length: 5 }).notNull().default("en"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("feedback_sessions_location").on(t.locationId, t.startedAt)],
);

export const feedbackResponses = pgTable(
  "feedback_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .unique()
      .references(() => feedbackSessions.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    tags: text("tags").array().notNull().default([]),
    comment: text("comment").notNull().default(""),
    kind: feedbackKindEnum("kind").notNull(),
    status: feedbackStatusEnum("status").notNull().default("new"),
    needsAttention: boolean("needs_attention").notNull().default(false),
    customerName: varchar("customer_name", { length: 120 }),
    customerContact: varchar("customer_contact", { length: 160 }),
    contactConsent: boolean("contact_consent").notNull().default(false),
    postedSelfReport: boolean("posted_self_report").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("feedback_responses_business_time").on(t.businessId, t.createdAt)],
);

export const reviewDrafts = pgTable("review_drafts", {
  id: uuid("id").primaryKey().defaultRandom(),
  businessId: uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => feedbackSessions.id, { onDelete: "cascade" }),
  language: varchar("language", { length: 5 }).notNull(),
  tone: varchar("tone", { length: 20 }).notNull(),
  sourceText: text("source_text").notNull(),
  draftText: text("draft_text").notNull(),
  model: varchar("model", { length: 60 }).notNull(),
  copiedAt: timestamp("copied_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    locationId: uuid("location_id").references(() => locations.id, { onDelete: "set null" }),
    sessionId: uuid("session_id").references(() => feedbackSessions.id, { onDelete: "set null" }),
    type: varchar("type", { length: 40 }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, string | number | boolean>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("events_business_time").on(t.businessId, t.createdAt),
    index("events_business_type_time").on(t.businessId, t.type, t.createdAt),
    index("events_session").on(t.sessionId),
  ],
);

export const feedbackNotes = pgTable(
  "feedback_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    feedbackResponseId: uuid("feedback_response_id")
      .notNull()
      .references(() => feedbackResponses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("feedback_notes_response").on(t.feedbackResponseId)],
);

export const notificationStatusEnum = pgEnum("notification_status", ["sent", "failed", "skipped"]);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    feedbackResponseId: uuid("feedback_response_id").references(() => feedbackResponses.id, { onDelete: "cascade" }),
    channel: varchar("channel", { length: 20 }).notNull().default("email"),
    recipient: varchar("recipient", { length: 254 }).notNull(),
    status: notificationStatusEnum("status").notNull(),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("notifications_response_recipient").on(t.feedbackResponseId, t.recipient)],
);

export const planEnum = pgEnum("plan_code", ["starter", "growth", "pro"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["trial", "active", "cancelled"]);

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  businessId: uuid("business_id")
    .notNull()
    .unique()
    .references(() => businesses.id, { onDelete: "cascade" }),
  plan: planEnum("plan").notNull(),
  status: subscriptionStatusEnum("status").notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
  ...timestamps,
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  businessId: uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  plan: planEnum("plan").notNull(),
  months: integer("months").notNull(),
  amountInr: integer("amount_inr").notNull(),
  note: text("note").notNull().default(""),
  recordedBy: text("recorded_by")
    .notNull()
    .references(() => user.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adminAudit = pgTable(
  "admin_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminUserId: text("admin_user_id")
      .notNull()
      .references(() => user.id),
    action: varchar("action", { length: 40 }).notNull(),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "set null" }),
    metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("admin_audit_business").on(t.businessId, t.createdAt)],
);

export const businessesRelations = relations(businesses, ({ many }) => ({
  locations: many(locations),
  memberships: many(memberships),
}));

export const locationsRelations = relations(locations, ({ one }) => ({
  business: one(businesses, { fields: [locations.businessId], references: [businesses.id] }),
}));

export type User = typeof user.$inferSelect;
export type Business = typeof businesses.$inferSelect;
export type Location = typeof locations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type FeedbackStatus = (typeof feedbackStatusEnum.enumValues)[number];
export type PlanCode = (typeof planEnum.enumValues)[number];
export type Role = (typeof roleEnum.enumValues)[number];
export type QrCode = typeof qrCodes.$inferSelect;
export type FeedbackResponse = typeof feedbackResponses.$inferSelect;
export type QrStatus = (typeof qrStatusEnum.enumValues)[number];
