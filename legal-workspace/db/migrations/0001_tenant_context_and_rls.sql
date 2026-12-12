-- LW-003: tenant context, role grants and fail-closed row-level security.
--
-- Roles (created by scripts/db/provision.ts, never by migrations):
--   lw_migrator  owner of every object here; BYPASSRLS; migrations and seed only
--   lw_app       runtime domain role; not owner, not superuser, NOBYPASSRLS
--   lw_identity  sign-in / membership bootstrap; no tenant-domain table grants
--
-- Tenant context is TRANSACTION-LOCAL: the server sets app.user_id and
-- app.tenant_id with set_config(..., true) inside the same transaction as the
-- domain queries (lib/db/tenant-context.ts). Policies never trust app.tenant_id
-- directly; app.current_tenant_id() returns it only when that user holds an
-- ACTIVE membership in that tenant. Missing, malformed, mismatched or revoked
-- context yields NULL, which matches no rows and fails every WITH CHECK.
--
-- Append-only: once published, fix problems in a new migration.

REVOKE ALL ON SCHEMA "app" FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON SCHEMA "identity" FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA "app" TO lw_app, lw_identity;
--> statement-breakpoint
GRANT USAGE ON SCHEMA "identity" TO lw_app, lw_identity;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Context functions
-- ---------------------------------------------------------------------------

-- Parses a transaction setting as a UUID; anything else (unset, empty after a
-- previous transaction, malformed) is NULL rather than an error.
CREATE FUNCTION "app"."setting_uuid"(setting_name text)
RETURNS uuid
LANGUAGE sql
STABLE
PARALLEL RESTRICTED
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT CASE
    WHEN value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN value::uuid
  END
  FROM (SELECT lower(current_setting(setting_name, true)) AS value) AS setting
$$;
--> statement-breakpoint

CREATE FUNCTION "app"."current_user_id"()
RETURNS uuid
LANGUAGE sql
STABLE
PARALLEL RESTRICTED
SET search_path = pg_catalog, pg_temp
AS $$ SELECT app.setting_uuid('app.user_id') $$;
--> statement-breakpoint

-- SECURITY DEFINER so the membership check itself is not filtered by the
-- caller's RLS. Owned by lw_migrator; search_path pinned (pg_temp last, per the
-- PostgreSQL SECURITY DEFINER guidance) and every object schema-qualified.
CREATE FUNCTION "app"."current_tenant_id"()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
PARALLEL RESTRICTED
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT membership.tenant_id
  FROM app.tenant_memberships AS membership
  WHERE membership.user_id = app.setting_uuid('app.user_id')
    AND membership.tenant_id = app.setting_uuid('app.tenant_id')
    AND membership.status = 'active'
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION "app"."setting_uuid"(text) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."current_user_id"() FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."current_tenant_id"() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."setting_uuid"(text) TO lw_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."current_user_id"() TO lw_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."current_tenant_id"() TO lw_app;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Row-level security: enabled AND forced on every table in this boundary.
-- No policy exists for PUBLIC, so any role without an explicit policy sees
-- nothing. "(SELECT fn())" makes the planner evaluate context once per query.
-- ---------------------------------------------------------------------------

ALTER TABLE "app"."tenants" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."tenants" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."tenant_memberships" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."tenant_memberships" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."business_units" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."business_units" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."users" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."users" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- Runtime (lw_app): read-only view of its own tenant and memberships.
-- Tenant creation and membership administration are not runtime grants yet
-- (role administration is LW-005/LW-020).
GRANT SELECT ON "app"."tenants" TO lw_app;
--> statement-breakpoint
CREATE POLICY "tenants_app_select" ON "app"."tenants"
  FOR SELECT TO lw_app
  USING ("id" = (SELECT app.current_tenant_id()));
--> statement-breakpoint
GRANT SELECT ON "app"."tenant_memberships" TO lw_app;
--> statement-breakpoint
CREATE POLICY "tenant_memberships_app_select" ON "app"."tenant_memberships"
  FOR SELECT TO lw_app
  USING ("tenant_id" = (SELECT app.current_tenant_id()));
--> statement-breakpoint

-- Runtime may see global identity rows only for people in its current tenant.
GRANT SELECT ON "identity"."users" TO lw_app;
--> statement-breakpoint
CREATE POLICY "users_app_select_tenant_members" ON "identity"."users"
  FOR SELECT TO lw_app
  USING (EXISTS (
    SELECT 1 FROM app.tenant_memberships AS membership
    WHERE membership.user_id = "users"."id"
      AND membership.tenant_id = (SELECT app.current_tenant_id())
  ));
--> statement-breakpoint

-- Tenant-domain data: full CRUD, strictly inside the verified tenant.
GRANT SELECT, INSERT, UPDATE, DELETE ON "app"."business_units" TO lw_app;
--> statement-breakpoint
CREATE POLICY "business_units_tenant_isolation" ON "app"."business_units"
  FOR ALL TO lw_app
  USING ("tenant_id" = (SELECT app.current_tenant_id()))
  WITH CHECK ("tenant_id" = (SELECT app.current_tenant_id()));
--> statement-breakpoint

-- Identity/bootstrap (lw_identity): resolve a signed-in user's memberships
-- BEFORE tenant context exists. No grants on tenant-domain tables.
GRANT SELECT, INSERT, UPDATE ON "identity"."users" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "users_identity_select" ON "identity"."users"
  FOR SELECT TO lw_identity USING (true);
--> statement-breakpoint
CREATE POLICY "users_identity_insert" ON "identity"."users"
  FOR INSERT TO lw_identity WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY "users_identity_update" ON "identity"."users"
  FOR UPDATE TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT ON "app"."tenant_memberships" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "tenant_memberships_identity_select" ON "app"."tenant_memberships"
  FOR SELECT TO lw_identity USING (true);
--> statement-breakpoint
GRANT SELECT ON "app"."tenants" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "tenants_identity_select" ON "app"."tenants"
  FOR SELECT TO lw_identity USING (true);
