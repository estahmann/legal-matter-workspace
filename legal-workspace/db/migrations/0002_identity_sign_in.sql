CREATE TABLE "identity"."accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_provider_account_key" UNIQUE("provider_id","account_id"),
	CONSTRAINT "accounts_credential_only_check" CHECK ("identity"."accounts"."provider_id" = 'credential' and "identity"."accounts"."password" is not null)
);
--> statement-breakpoint
CREATE TABLE "app"."invitations" (
	"tenant_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"roles" text[] NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_user_id" uuid,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	CONSTRAINT "invitations_pkey" PRIMARY KEY("tenant_id","id"),
	CONSTRAINT "invitations_token_hash_key" UNIQUE("token_hash"),
	CONSTRAINT "invitations_email_format_check" CHECK ("app"."invitations"."email" ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length("app"."invitations"."email") <= 320),
	CONSTRAINT "invitations_email_lowercase_check" CHECK ("app"."invitations"."email" = lower("app"."invitations"."email")),
	CONSTRAINT "invitations_display_name_check" CHECK (length(btrim("app"."invitations"."display_name")) between 1 and 200 and "app"."invitations"."display_name" !~ '[[:cntrl:]]'),
	CONSTRAINT "invitations_roles_check" CHECK (cardinality("app"."invitations"."roles") between 1 and 5 and "app"."invitations"."roles" <@ array['attorney', 'paralegal', 'legal_administrative_staff', 'legal_administrator', 'leadership']::text[]),
	CONSTRAINT "invitations_attorney_administrator_check" CHECK ("app"."invitations"."invited_by" is null or not ('legal_administrator' = any("app"."invitations"."roles") and 'attorney' = any("app"."invitations"."roles"))),
	CONSTRAINT "invitations_bootstrap_role_check" CHECK ("app"."invitations"."invited_by" is not null or 'legal_administrator' = any("app"."invitations"."roles")),
	CONSTRAINT "invitations_token_hash_format_check" CHECK ("app"."invitations"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "invitations_expiry_check" CHECK ("app"."invitations"."expires_at" > "app"."invitations"."created_at"),
	CONSTRAINT "invitations_accepted_consistency_check" CHECK (("app"."invitations"."accepted_at" is null) = ("app"."invitations"."accepted_user_id" is null)),
	CONSTRAINT "invitations_revoked_consistency_check" CHECK (("app"."invitations"."revoked_at" is null) = ("app"."invitations"."revoked_by" is null)),
	CONSTRAINT "invitations_single_outcome_check" CHECK ("app"."invitations"."accepted_at" is null or "app"."invitations"."revoked_at" is null)
);
--> statement-breakpoint
CREATE TABLE "app"."membership_roles" (
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"granted_by" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_roles_pkey" PRIMARY KEY("tenant_id","user_id","role"),
	CONSTRAINT "membership_roles_role_check" CHECK ("app"."membership_roles"."role" in ('attorney', 'paralegal', 'legal_administrative_staff', 'legal_administrator', 'leadership'))
);
--> statement-breakpoint
CREATE TABLE "identity"."notifications" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "identity"."notifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"event_id" bigint NOT NULL,
	"recipient_user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"tenant_name" text,
	"actor_display_name" text,
	"subject_display_name" text,
	"roles" text[],
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	CONSTRAINT "notifications_event_recipient_kind_key" UNIQUE("event_id","recipient_user_id","kind"),
	CONSTRAINT "notifications_kind_check" CHECK ("identity"."notifications"."kind" in ('member_joined', 'member_access_revoked', 'member_two_factor_reset', 'administrator_handover', 'your_two_factor_reset', 'your_password_changed', 'your_two_factor_enabled', 'your_recovery_codes_regenerated')),
	CONSTRAINT "notifications_roles_check" CHECK ("identity"."notifications"."roles" is null or "identity"."notifications"."roles" <@ array['attorney', 'paralegal', 'legal_administrative_staff', 'legal_administrator', 'leadership']::text[]),
	CONSTRAINT "notifications_attempts_check" CHECK ("identity"."notifications"."attempts" >= 0),
	CONSTRAINT "notifications_sent_after_attempt_check" CHECK ("identity"."notifications"."sent_at" is null or "identity"."notifications"."last_attempt_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "identity"."rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rate_limits_key_format_check" CHECK ("identity"."rate_limits"."key" ~ '^[a-z0-9:-]{1,64}:[0-9a-f]{64}$'),
	CONSTRAINT "rate_limits_count_check" CHECK ("identity"."rate_limits"."count" >= 1)
);
--> statement-breakpoint
CREATE TABLE "identity"."security_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "identity"."security_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"event_type" text NOT NULL,
	"tenant_id" uuid,
	"actor_user_id" uuid,
	"subject_user_id" uuid,
	CONSTRAINT "security_events_type_check" CHECK ("identity"."security_events"."event_type" in ('invitation_created', 'invitation_revoked', 'invitation_accepted', 'membership_revoked', 'two_factor_reset', 'sign_in', 'password_reset', 'password_changed', 'two_factor_enabled', 'recovery_codes_regenerated', 'administrator_handover'))
);
--> statement-breakpoint
CREATE TABLE "identity"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_key" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "identity"."two_factors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT true NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	CONSTRAINT "two_factors_user_id_key" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "identity"."used_authenticator_codes" (
	"user_id" uuid NOT NULL,
	"code_digest" text NOT NULL,
	"used_at" timestamp with time zone NOT NULL,
	CONSTRAINT "used_authenticator_codes_pkey" PRIMARY KEY("user_id","code_digest"),
	CONSTRAINT "used_authenticator_codes_digest_check" CHECK ("identity"."used_authenticator_codes"."code_digest" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "identity"."verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "image" text;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "two_factor_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."users" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_accepted_user_id_users_id_fk" FOREIGN KEY ("accepted_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_invited_by_fkey" FOREIGN KEY ("tenant_id","invited_by") REFERENCES "app"."tenant_memberships"("tenant_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."invitations" ADD CONSTRAINT "invitations_revoked_by_fkey" FOREIGN KEY ("tenant_id","revoked_by") REFERENCES "app"."tenant_memberships"("tenant_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_membership_fkey" FOREIGN KEY ("tenant_id","user_id") REFERENCES "app"."tenant_memberships"("tenant_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ADD CONSTRAINT "membership_roles_granted_by_fkey" FOREIGN KEY ("tenant_id","granted_by") REFERENCES "app"."tenant_memberships"("tenant_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."notifications" ADD CONSTRAINT "notifications_event_id_security_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "identity"."security_events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."notifications" ADD CONSTRAINT "notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."security_events" ADD CONSTRAINT "security_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."security_events" ADD CONSTRAINT "security_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."security_events" ADD CONSTRAINT "security_events_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."two_factors" ADD CONSTRAINT "two_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."used_authenticator_codes" ADD CONSTRAINT "used_authenticator_codes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "identity"."accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_pending_email_key" ON "app"."invitations" USING btree ("tenant_id",lower("email")) WHERE "app"."invitations"."accepted_at" is null and "app"."invitations"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "notifications_unsent_idx" ON "identity"."notifications" USING btree ("id") WHERE "identity"."notifications"."sent_at" is null;--> statement-breakpoint
CREATE INDEX "security_events_subject_idx" ON "identity"."security_events" USING btree ("subject_user_id","occurred_at");--> statement-breakpoint
CREATE INDEX "security_events_tenant_idx" ON "identity"."security_events" USING btree ("tenant_id","occurred_at");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "identity"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "identity"."verifications" USING btree ("identifier");--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_image_unused_check" CHECK ("identity"."users"."image" is null);--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_email_lowercase_check" CHECK ("identity"."users"."email" = lower("identity"."users"."email"));--> statement-breakpoint
ALTER TABLE "identity"."users" ADD CONSTRAINT "users_display_name_printable_check" CHECK ("identity"."users"."display_name" !~ '[[:cntrl:]]');