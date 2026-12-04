import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import argon2 from "argon2";

import { db, pool } from "@/db/client";

import {
  adminUsers,
  authAccounts,
  authSessions,
  authVerifications,
  authRateLimits,
} from "@/db/schema";

// --------------------------------------------------
// ENVIRONMENT VALIDATION
// --------------------------------------------------

const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL;

if (!secret || secret.length < 32) {
  throw new Error("Invalid BETTER_AUTH_SECRET");
}

if (!baseURL) {
  throw new Error("BETTER_AUTH_URL is missing");
}

// --------------------------------------------------
// AUTHENTICATION CONSTANTS
// --------------------------------------------------

const SESSION_ABSOLUTE_TIMEOUT = 8 * 60 * 60;

const passwordHashOptions = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

// --------------------------------------------------
// BETTER AUTH CONFIGURATION
// --------------------------------------------------

export const auth = betterAuth({
  appName: "Khaji Pakhsh",

  baseURL,

  secret,

  trustedOrigins: [new URL(baseURL).origin],

  // ------------------------------------------
  // DATABASE ADAPTER
  // ------------------------------------------

  database: drizzleAdapter(db, {
    provider: "pg",

    schema: {
      user: adminUsers,
      account: authAccounts,
      session: authSessions,
      verification: authVerifications,
      rateLimit: authRateLimits,
    },

    transaction: true,
  }),

  // ------------------------------------------
  // ADVANCED CONFIGURATION
  // ------------------------------------------
  advanced: {
    useSecureCookies:
      process.env.NODE_ENV === "production" ||
      new URL(baseURL).protocol === "https:",

    database: {
      generateId: "serial",
    },

    ipAddress: {
      ipAddressHeaders:
        process.env.NODE_ENV === "production"
          ? ["x-real-ip"]
          : [],
    },
  },
  // ------------------------------------------
  // USER FIELD MAPPING
  // ------------------------------------------

  user: {
    fields: {
      name: "displayName",
    },
  },

  // ------------------------------------------
  // EMAIL AND PASSWORD AUTHENTICATION
  // ------------------------------------------

  emailAndPassword: {
    enabled: true,

    disableSignUp: true,

    autoSignIn: false,

    minPasswordLength: 15,

    maxPasswordLength: 128,

    password: {
      hash: (password) =>
        argon2.hash(password, passwordHashOptions),

      verify: ({ hash, password }) =>
        argon2.verify(hash, password),
    },
  },

  // ------------------------------------------
  // PREVENT DISABLED ADMIN LOGIN
  // ------------------------------------------

  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const result = await pool.query(
            `SELECT is_active
             FROM public.admin_users
             WHERE id = $1`,
            [String(session.userId)]
          );

          if (
            result.rowCount !== 1 ||
            result.rows[0].is_active !== true
          ) {
            throw new APIError("UNAUTHORIZED", {
              message: "Invalid email or password",
            });
          }
        },
      },
    },
  },

  // ------------------------------------------
  // SESSION MANAGEMENT
  // ------------------------------------------

  session: {
    expiresIn: SESSION_ABSOLUTE_TIMEOUT,

    disableSessionRefresh: true,

    cookieCache: {
      enabled: false,
    },
  },

  // ------------------------------------------
  // PERSISTENT RATE LIMITING
  // ------------------------------------------

  rateLimit: {
    enabled: true,

    storage: "database",

    modelName: "rateLimit",

    window: 60,

    max: 100,

    customRules: {
      "/sign-in/email": {
        window: 60,
        max: 5,
      },

      "/sign-out": {
        window: 60,
        max: 20,
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
