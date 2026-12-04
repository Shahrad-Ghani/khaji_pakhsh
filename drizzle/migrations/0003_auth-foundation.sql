
CREATE TABLE "auth_accounts" (
    "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auth_accounts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
    "account_id" text NOT NULL,
    "provider_id" text NOT NULL,
    "user_id" bigint NOT NULL,
    "access_token" text,
    "refresh_token" text,
    "id_token" text,
    "access_token_expires_at" timestamp with time zone,
    "refresh_token_expires_at" timestamp with time zone,
    "scope" text,
    "password" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "auth_accounts_provider_account_uq" UNIQUE("provider_id","account_id")
);
--> statement-breakpoint

CREATE TABLE "auth_sessions" (
    "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auth_sessions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
    "expires_at" timestamp with time zone NOT NULL,
    "token" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
    "ip_address" text,
    "user_agent" text,
    "user_id" bigint NOT NULL,
    "last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "auth_sessions_token_uq" UNIQUE("token")
);
--> statement-breakpoint

CREATE TABLE "auth_verifications" (
    "id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auth_verifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
    "identifier" text NOT NULL,
    "value" text NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

ALTER TABLE "admin_users"
    ALTER COLUMN "password_hash" DROP NOT NULL;
--> statement-breakpoint

ALTER TABLE "admin_users"
    ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;
--> statement-breakpoint

ALTER TABLE "admin_users"
    ADD COLUMN "image" text;
--> statement-breakpoint

ALTER TABLE "auth_accounts"
    ADD CONSTRAINT "auth_accounts_user_id_admin_users_id_fk"
    FOREIGN KEY ("user_id")
    REFERENCES "public"."admin_users"("id")
    ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

ALTER TABLE "auth_sessions"
    ADD CONSTRAINT "auth_sessions_user_id_admin_users_id_fk"
    FOREIGN KEY ("user_id")
    REFERENCES "public"."admin_users"("id")
    ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint

CREATE INDEX "auth_accounts_user_id_ix"
    ON "auth_accounts" USING btree ("user_id");
--> statement-breakpoint

CREATE INDEX "auth_sessions_user_id_ix"
    ON "auth_sessions" USING btree ("user_id");
--> statement-breakpoint

CREATE INDEX "auth_verifications_identifier_ix"
    ON "auth_verifications" USING btree ("identifier");
