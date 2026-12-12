CREATE SCHEMA "app";
--> statement-breakpoint
CREATE SCHEMA "identity";
--> statement-breakpoint
CREATE TABLE "app"."business_units" (
	"tenant_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"lead_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_units_pkey" PRIMARY KEY("tenant_id","id"),
	CONSTRAINT "business_units_tenant_code_key" UNIQUE("tenant_id","code"),
	CONSTRAINT "business_units_code_format_check" CHECK ("app"."business_units"."code" ~ '^[A-Z0-9][A-Z0-9_-]{0,31}$'),
	CONSTRAINT "business_units_name_check" CHECK (length(btrim("app"."business_units"."name")) between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "app"."tenant_memberships" (
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "tenant_memberships_pkey" PRIMARY KEY("tenant_id","user_id"),
	CONSTRAINT "tenant_memberships_status_check" CHECK ("app"."tenant_memberships"."status" in ('active', 'revoked')),
	CONSTRAINT "tenant_memberships_revoked_at_check" CHECK (("app"."tenant_memberships"."status" = 'revoked') = ("app"."tenant_memberships"."revoked_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "app"."tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_slug_key" UNIQUE("slug"),
	CONSTRAINT "tenants_slug_format_check" CHECK ("app"."tenants"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length("app"."tenants"."slug") between 3 and 63),
	CONSTRAINT "tenants_name_check" CHECK (length(btrim("app"."tenants"."name")) between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "identity"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_format_check" CHECK ("identity"."users"."email" ~ '^[^@[:space:]]+@[^@[:space:]]+$' and length("identity"."users"."email") <= 320),
	CONSTRAINT "users_display_name_check" CHECK (length(btrim("identity"."users"."display_name")) between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "app"."business_units" ADD CONSTRAINT "business_units_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."business_units" ADD CONSTRAINT "business_units_lead_membership_fkey" FOREIGN KEY ("tenant_id","lead_user_id") REFERENCES "app"."tenant_memberships"("tenant_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."tenant_memberships" ADD CONSTRAINT "tenant_memberships_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "app"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."tenant_memberships" ADD CONSTRAINT "tenant_memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "identity"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tenant_memberships_user_active_idx" ON "app"."tenant_memberships" USING btree ("user_id") WHERE "app"."tenant_memberships"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower_key" ON "identity"."users" USING btree (lower("email"));