import {
  pgTable,
  bigint,
  integer,
  text,
  timestamp,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { adminUsers } from "./admin";

// Shared timestamp configuration.
// PostgreSQL timestamptz is preserved.
// String mode is supported by Better Auth's Drizzle adapter.

const authTimestamp = (name: string) =>
  timestamp(name, {
    withTimezone: true,
    mode: "date",
  });
// --------------------------------------------------
// AUTH ACCOUNTS
// --------------------------------------------------

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),

    accountId: text("account_id").notNull(),

    providerId: text("provider_id").notNull(),

    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => adminUsers.id, {
        onDelete: "cascade",
      }),

    accessToken: text("access_token"),

    refreshToken: text("refresh_token"),

    idToken: text("id_token"),

    accessTokenExpiresAt: authTimestamp(
      "access_token_expires_at"
    ),

    refreshTokenExpiresAt: authTimestamp(
      "refresh_token_expires_at"
    ),

    scope: text("scope"),

    password: text("password"),

    createdAt: authTimestamp("created_at")
      .defaultNow()
      .notNull(),

    updatedAt: authTimestamp("updated_at")
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("auth_accounts_provider_account_uq").on(
      table.providerId,
      table.accountId
    ),

    index("auth_accounts_user_id_ix").on(table.userId),
  ]
);

// --------------------------------------------------
// AUTH SESSIONS
// --------------------------------------------------

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),

    expiresAt: authTimestamp("expires_at").notNull(),

    token: text("token").notNull(),

    createdAt: authTimestamp("created_at")
      .defaultNow()
      .notNull(),

    updatedAt: authTimestamp("updated_at")
      .defaultNow()
      .notNull(),

    ipAddress: text("ip_address"),

    userAgent: text("user_agent"),

    userId: bigint("user_id", { mode: "number" })
      .notNull()
      .references(() => adminUsers.id, {
        onDelete: "cascade",
      }),

    lastActivityAt: authTimestamp("last_activity_at")
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("auth_sessions_token_uq").on(table.token),

    index("auth_sessions_user_id_ix").on(table.userId),
  ]
);

// --------------------------------------------------
// AUTH VERIFICATIONS
// --------------------------------------------------

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),

    identifier: text("identifier").notNull(),

    value: text("value").notNull(),

    expiresAt: authTimestamp("expires_at").notNull(),

    createdAt: authTimestamp("created_at")
      .defaultNow()
      .notNull(),

    updatedAt: authTimestamp("updated_at")
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("auth_verifications_identifier_ix").on(
      table.identifier
    ),
  ]
);
export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),

    key: text("key")
      .notNull()
      .unique("auth_rate_limits_key_uq"),

    count: integer("count")
      .notNull(),

    lastRequest: bigint("last_request", {
      mode: "number",
    }).notNull(),
  }
);