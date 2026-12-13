-- LW-004: sign-in boundary. Row-level security, least-privilege grants and the
-- reviewed SECURITY DEFINER functions behind invitations, access revocation and
-- two-step verification resets (ADR-003, docs/security/access-policy.md).
--
-- Principles:
--   * Better Auth's storage (sessions, accounts, verifications, two_factors),
--     the sign-in rate limiter's rate_limits and the one-time-code register
--     used_authenticator_codes are reachable only by lw_identity, and only with the commands
--     Better Auth needs. Accounts and users are never inserted by it: signup is
--     disabled and accounts are created only by invitation acceptance below.
--   * lw_identity loses its LW-003 table-wide read of tenants and memberships;
--     identity.active_tenants_for_user() returns one user's active tenants.
--   * Administrator functions take the actor and tenant from the database-
--     verified context (app.current_user_id()/app.current_tenant_id()), never
--     from parameters, and require the legal_administrator role.
--   * identity.security_events is append-only: no role may write it directly;
--     only these functions do. A tenant's Legal Administrators may read that
--     tenant's events (People page activity).
--   * Each event queues its email notices in identity.notifications in the same
--     transaction (trigger below); only lw_identity's sender reads that outbox.
--
-- Custom SQLSTATEs (mapped to typed errors in lib/identity/errors.ts):
--   LWA01 not_authorized          LWA05 invalid_target
--   LWA02 invalid_invitation      LWA06 member_of_other_tenant
--   LWA03 account_exists          LWA07 email_mismatch
--   LWA04 already_member          LWA08 two_factor_required
--   LWA09 invalid_input           LWA10 attorney_administrator_combination
--
-- Append-only: once published, fix problems in a new migration.

-- ---------------------------------------------------------------------------
-- Row-level security: enabled and forced on every new table.
-- ---------------------------------------------------------------------------

ALTER TABLE "identity"."sessions" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."sessions" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."accounts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."accounts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."verifications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."verifications" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."two_factors" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."two_factors" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."rate_limits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."rate_limits" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."security_events" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."security_events" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."used_authenticator_codes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."used_authenticator_codes" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."notifications" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "identity"."notifications" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."membership_roles" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."membership_roles" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."invitations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "app"."invitations" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Better Auth storage: lw_identity only. Privileges select the commands;
-- each policy admits lw_identity for whatever it is granted.
-- ---------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON "identity"."sessions" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "sessions_identity_all" ON "identity"."sessions"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Password change and reset update the credential; nothing else may change.
GRANT SELECT, UPDATE ("password", "updated_at") ON "identity"."accounts" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "accounts_identity_all" ON "identity"."accounts"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "identity"."verifications" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "verifications_identity_all" ON "identity"."verifications"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
-- No DELETE: disabling two-step verification is not offered; an administrator
-- reset goes through app.reset_two_factor().
GRANT SELECT, INSERT, UPDATE ON "identity"."two_factors" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "two_factors_identity_all" ON "identity"."two_factors"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "identity"."rate_limits" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "rate_limits_identity_all" ON "identity"."rate_limits"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
-- One-time authenticator codes: claim (insert) and prune (delete) only.
GRANT SELECT, INSERT, DELETE ON "identity"."used_authenticator_codes" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "used_authenticator_codes_identity_all" ON "identity"."used_authenticator_codes"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint
-- The notice sender reads the outbox and records delivery attempts only;
-- notices are queued by the trigger below, never by a runtime role.
GRANT SELECT, UPDATE ("attempts", "last_attempt_at", "sent_at")
  ON "identity"."notifications" TO lw_identity;
--> statement-breakpoint
CREATE POLICY "notifications_identity_all" ON "identity"."notifications"
  FOR ALL TO lw_identity USING (true) WITH CHECK (true);
--> statement-breakpoint

-- identity.users: lw_identity may read and record two-step enrolment only.
-- Users are created by invitation acceptance; names and emails do not change
-- through Better Auth.
REVOKE INSERT, UPDATE ON "identity"."users" FROM lw_identity;
--> statement-breakpoint
DROP POLICY "users_identity_insert" ON "identity"."users";
--> statement-breakpoint
GRANT UPDATE ("two_factor_enabled", "updated_at") ON "identity"."users" TO lw_identity;
--> statement-breakpoint

-- Narrow LW-003's bootstrap reads to a function returning one user's tenants.
DROP POLICY "tenant_memberships_identity_select" ON "app"."tenant_memberships";
--> statement-breakpoint
REVOKE SELECT ON "app"."tenant_memberships" FROM lw_identity;
--> statement-breakpoint
DROP POLICY "tenants_identity_select" ON "app"."tenants";
--> statement-breakpoint
REVOKE SELECT ON "app"."tenants" FROM lw_identity;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Tenant tables for the runtime (lw_app): read-only inside verified context.
-- Writes happen only through the administrator functions below.
-- ---------------------------------------------------------------------------

GRANT SELECT ON "app"."membership_roles" TO lw_app;
--> statement-breakpoint
CREATE POLICY "membership_roles_app_select" ON "app"."membership_roles"
  FOR SELECT TO lw_app
  USING ("tenant_id" = (SELECT app.current_tenant_id()));
--> statement-breakpoint
-- Every column except token_hash.
GRANT SELECT ("tenant_id", "id", "email", "display_name", "roles", "invited_by",
  "created_at", "expires_at", "accepted_at", "accepted_user_id", "revoked_at",
  "revoked_by") ON "app"."invitations" TO lw_app;
--> statement-breakpoint
CREATE POLICY "invitations_app_select" ON "app"."invitations"
  FOR SELECT TO lw_app
  USING ("tenant_id" = (SELECT app.current_tenant_id()));
--> statement-breakpoint
-- Access activity for the People page: a tenant's events, to that tenant's
-- Legal Administrators only. Self-service events (no tenant) are not shown.
GRANT SELECT ON "identity"."security_events" TO lw_app;
--> statement-breakpoint
CREATE POLICY "security_events_app_select_administrator" ON "identity"."security_events"
  FOR SELECT TO lw_app
  USING (
    "tenant_id" = (SELECT app.current_tenant_id())
    AND EXISTS (
      SELECT 1 FROM app.membership_roles AS role_row
      WHERE role_row.tenant_id = "security_events"."tenant_id"
        AND role_row.user_id = (SELECT app.current_user_id())
        AND role_row.role = 'legal_administrator'
    )
  );
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Internal helper: the verified acting Legal Administrator. SECURITY INVOKER
-- and granted to no role; callable only from the definer functions below.
-- ---------------------------------------------------------------------------

CREATE FUNCTION "app"."acting_legal_administrator"(
  OUT actor_tenant_id uuid,
  OUT actor_user_id uuid
)
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  actor_tenant_id := app.current_tenant_id();
  actor_user_id := app.current_user_id();
  IF actor_tenant_id IS NULL OR actor_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM app.membership_roles AS role_row
    WHERE role_row.tenant_id = actor_tenant_id
      AND role_row.user_id = actor_user_id
      AND role_row.role = 'legal_administrator'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA01', MESSAGE = 'not_authorized';
  END IF;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."acting_legal_administrator"() FROM PUBLIC;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Administrator functions (lw_app, inside withTenantContext).
-- ---------------------------------------------------------------------------

CREATE FUNCTION "app"."create_invitation"(
  p_email text,
  p_display_name text,
  p_roles text[],
  p_token_hash text,
  p_expires_at timestamptz
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor record;
  invitation_id uuid;
BEGIN
  SELECT * INTO STRICT actor FROM app.acting_legal_administrator();
  -- The department already has a member (the inviter), so the system manager
  -- role cannot be combined with Attorney (access policy).
  IF 'legal_administrator' = ANY(p_roles) AND 'attorney' = ANY(p_roles) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA10', MESSAGE = 'attorney_administrator_combination';
  END IF;
  IF p_expires_at IS NULL OR p_expires_at <= now()
     OR p_expires_at > now() + interval '30 days' THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA09', MESSAGE = 'invalid_input';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM app.tenant_memberships AS membership
    JOIN identity.users AS person ON person.id = membership.user_id
    WHERE membership.tenant_id = actor.actor_tenant_id
      AND membership.status = 'active'
      AND person.email = lower(btrim(p_email))
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA04', MESSAGE = 'already_member';
  END IF;
  -- A new invitation replaces any pending one for the same person.
  UPDATE app.invitations AS pending
  SET revoked_at = now(), revoked_by = actor.actor_user_id
  WHERE pending.tenant_id = actor.actor_tenant_id
    AND lower(pending.email) = lower(btrim(p_email))
    AND pending.accepted_at IS NULL
    AND pending.revoked_at IS NULL;
  INSERT INTO app.invitations
    (tenant_id, email, display_name, roles, token_hash, invited_by, expires_at)
  VALUES
    (actor.actor_tenant_id, lower(btrim(p_email)), btrim(p_display_name),
     ARRAY(SELECT DISTINCT granted FROM unnest(p_roles) AS granted ORDER BY 1),
     p_token_hash, actor.actor_user_id, p_expires_at)
  RETURNING id INTO invitation_id;
  INSERT INTO identity.security_events (event_type, tenant_id, actor_user_id)
  VALUES ('invitation_created', actor.actor_tenant_id, actor.actor_user_id);
  RETURN invitation_id;
END
$$;
--> statement-breakpoint

CREATE FUNCTION "app"."revoke_invitation"(p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO STRICT actor FROM app.acting_legal_administrator();
  UPDATE app.invitations AS pending
  SET revoked_at = now(), revoked_by = actor.actor_user_id
  WHERE pending.tenant_id = actor.actor_tenant_id
    AND pending.id = p_invitation_id
    AND pending.accepted_at IS NULL
    AND pending.revoked_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA05', MESSAGE = 'invalid_target';
  END IF;
  INSERT INTO identity.security_events (event_type, tenant_id, actor_user_id)
  VALUES ('invitation_revoked', actor.actor_tenant_id, actor.actor_user_id);
END
$$;
--> statement-breakpoint

-- Ends a person's access to the administrator's tenant. Their roles there are
-- removed so a later re-invitation cannot silently restore them. Sessions end
-- only when no active membership remains anywhere: another tenant's access is
-- not this administrator's to end, and tenant context re-checks membership on
-- every transaction regardless.
CREATE FUNCTION "app"."revoke_membership"(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO STRICT actor FROM app.acting_legal_administrator();
  IF p_user_id IS NULL OR p_user_id = actor.actor_user_id THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA05', MESSAGE = 'invalid_target';
  END IF;
  PERFORM 1 FROM identity.users AS person WHERE person.id = p_user_id FOR UPDATE;
  UPDATE app.tenant_memberships AS membership
  SET status = 'revoked', revoked_at = now()
  WHERE membership.tenant_id = actor.actor_tenant_id
    AND membership.user_id = p_user_id
    AND membership.status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA05', MESSAGE = 'invalid_target';
  END IF;
  DELETE FROM app.membership_roles AS role_row
  WHERE role_row.tenant_id = actor.actor_tenant_id
    AND role_row.user_id = p_user_id;
  IF NOT EXISTS (
    SELECT 1 FROM app.tenant_memberships AS other
    WHERE other.user_id = p_user_id AND other.status = 'active'
  ) THEN
    DELETE FROM identity.sessions AS session_row
    WHERE session_row.user_id = p_user_id;
  END IF;
  INSERT INTO identity.security_events
    (event_type, tenant_id, actor_user_id, subject_user_id)
  VALUES
    ('membership_revoked', actor.actor_tenant_id, actor.actor_user_id, p_user_id);
END
$$;
--> statement-breakpoint

-- User decision, December 12, 2026 (access policy): a Legal Administrator may
-- reset another person's two-step verification, never their own, and only when
-- every active membership of that person is in the administrator's tenant.
CREATE FUNCTION "app"."reset_two_factor"(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO STRICT actor FROM app.acting_legal_administrator();
  IF p_user_id IS NULL OR p_user_id = actor.actor_user_id THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA05', MESSAGE = 'invalid_target';
  END IF;
  -- Serializes with invitation acceptance for the same person.
  PERFORM 1 FROM identity.users AS person WHERE person.id = p_user_id FOR UPDATE;
  IF NOT EXISTS (
    SELECT 1 FROM app.tenant_memberships AS membership
    WHERE membership.tenant_id = actor.actor_tenant_id
      AND membership.user_id = p_user_id
      AND membership.status = 'active'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA05', MESSAGE = 'invalid_target';
  END IF;
  IF EXISTS (
    SELECT 1 FROM app.tenant_memberships AS other
    WHERE other.user_id = p_user_id
      AND other.status = 'active'
      AND other.tenant_id <> actor.actor_tenant_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA06', MESSAGE = 'member_of_other_tenant';
  END IF;
  DELETE FROM identity.two_factors AS factor WHERE factor.user_id = p_user_id;
  UPDATE identity.users AS person
  SET two_factor_enabled = false, updated_at = now()
  WHERE person.id = p_user_id;
  DELETE FROM identity.sessions AS session_row WHERE session_row.user_id = p_user_id;
  INSERT INTO identity.security_events
    (event_type, tenant_id, actor_user_id, subject_user_id)
  VALUES
    ('two_factor_reset', actor.actor_tenant_id, actor.actor_user_id, p_user_id);
END
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Internal acceptance helpers: SECURITY INVOKER, granted to no role, called
-- only from the definer acceptance functions below.
-- ---------------------------------------------------------------------------

-- A bootstrap invitation may combine Legal Administrator and Attorney only
-- for a department with no active member (the one-attorney department).
CREATE FUNCTION "app"."assert_role_combination_allowed"(
  p_tenant_id uuid,
  p_roles text[]
)
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF 'legal_administrator' = ANY(p_roles) AND 'attorney' = ANY(p_roles)
     AND EXISTS (
       SELECT 1 FROM app.tenant_memberships AS member
       WHERE member.tenant_id = p_tenant_id AND member.status = 'active'
     ) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA10', MESSAGE = 'attorney_administrator_combination';
  END IF;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."assert_role_combination_allowed"(uuid, text[]) FROM PUBLIC;
--> statement-breakpoint

-- User decision, December 12, 2026: when a non-attorney Legal Administrator
-- joins, any member holding both Legal Administrator and Attorney hands over
-- the system manager role and keeps Attorney.
CREATE FUNCTION "app"."complete_administrator_handover"(
  p_tenant_id uuid,
  p_new_administrator_id uuid,
  p_new_roles text[]
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  previous record;
BEGIN
  IF NOT 'legal_administrator' = ANY(p_new_roles) OR 'attorney' = ANY(p_new_roles) THEN
    RETURN;
  END IF;
  FOR previous IN
    DELETE FROM app.membership_roles AS admin_role
    WHERE admin_role.tenant_id = p_tenant_id
      AND admin_role.role = 'legal_administrator'
      AND admin_role.user_id <> p_new_administrator_id
      AND EXISTS (
        SELECT 1 FROM app.membership_roles AS attorney_role
        WHERE attorney_role.tenant_id = p_tenant_id
          AND attorney_role.user_id = admin_role.user_id
          AND attorney_role.role = 'attorney'
      )
    RETURNING admin_role.user_id
  LOOP
    INSERT INTO identity.security_events
      (event_type, tenant_id, actor_user_id, subject_user_id)
    VALUES
      ('administrator_handover', p_tenant_id, p_new_administrator_id, previous.user_id);
  END LOOP;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."complete_administrator_handover"(uuid, uuid, text[]) FROM PUBLIC;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Identity bootstrap functions (lw_identity, before any tenant context).
-- ---------------------------------------------------------------------------

-- Details are returned only for a pending, unexpired invitation; otherwise
-- only its status. An unknown token returns no row.
CREATE FUNCTION "identity"."invitation_for_token"(p_token_hash text)
RETURNS TABLE (
  status text,
  tenant_name text,
  email text,
  display_name text,
  roles text[],
  has_account boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT state.status,
         CASE WHEN state.status = 'pending' THEN tenant.name END,
         CASE WHEN state.status = 'pending' THEN invitation.email END,
         CASE WHEN state.status = 'pending' THEN invitation.display_name END,
         CASE WHEN state.status = 'pending' THEN invitation.roles END,
         CASE WHEN state.status = 'pending' THEN EXISTS (
           SELECT 1 FROM identity.users AS person
           WHERE lower(person.email) = lower(invitation.email)
         ) END
  FROM app.invitations AS invitation
  JOIN app.tenants AS tenant ON tenant.id = invitation.tenant_id
  CROSS JOIN LATERAL (
    SELECT CASE
      WHEN invitation.accepted_at IS NOT NULL THEN 'accepted'
      WHEN invitation.revoked_at IS NOT NULL THEN 'revoked'
      WHEN invitation.expires_at <= now() THEN 'expired'
      ELSE 'pending'
    END AS status
  ) AS state
  WHERE invitation.token_hash = p_token_hash
$$;
--> statement-breakpoint

-- Creates the account, credential, membership and role, and consumes the
-- invitation, in one transaction. The password arrives already hashed by
-- Better Auth's hasher in the server; the email is the invited address.
CREATE FUNCTION "identity"."accept_invitation_new_account"(
  p_token_hash text,
  p_display_name text,
  p_password_hash text
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  invitation app.invitations%ROWTYPE;
  new_user_id uuid;
BEGIN
  SELECT * INTO invitation FROM app.invitations AS candidate
  WHERE candidate.token_hash = p_token_hash
  FOR UPDATE;
  IF NOT FOUND OR invitation.accepted_at IS NOT NULL
     OR invitation.revoked_at IS NOT NULL OR invitation.expires_at <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA02', MESSAGE = 'invalid_invitation';
  END IF;
  IF EXISTS (
    SELECT 1 FROM identity.users AS person
    WHERE lower(person.email) = lower(invitation.email)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA03', MESSAGE = 'account_exists';
  END IF;
  IF p_password_hash IS NULL OR length(p_password_hash) NOT BETWEEN 32 AND 1024 THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA09', MESSAGE = 'invalid_input';
  END IF;
  PERFORM app.assert_role_combination_allowed(invitation.tenant_id, invitation.roles);
  INSERT INTO identity.users (email, display_name, email_verified)
  VALUES (invitation.email, btrim(p_display_name), true)
  RETURNING id INTO new_user_id;
  INSERT INTO identity.accounts (user_id, account_id, provider_id, password)
  VALUES (new_user_id, new_user_id::text, 'credential', p_password_hash);
  INSERT INTO app.tenant_memberships (tenant_id, user_id, status)
  VALUES (invitation.tenant_id, new_user_id, 'active');
  INSERT INTO app.membership_roles (tenant_id, user_id, role, granted_by)
  SELECT invitation.tenant_id, new_user_id, granted, invitation.invited_by
  FROM unnest(invitation.roles) AS granted;
  PERFORM app.complete_administrator_handover(invitation.tenant_id, new_user_id, invitation.roles);
  UPDATE app.invitations AS consumed
  SET accepted_at = now(), accepted_user_id = new_user_id
  WHERE consumed.tenant_id = invitation.tenant_id AND consumed.id = invitation.id;
  INSERT INTO identity.security_events
    (event_type, tenant_id, actor_user_id, subject_user_id)
  VALUES
    ('invitation_accepted', invitation.tenant_id, new_user_id, new_user_id);
  RETURN new_user_id;
END
$$;
--> statement-breakpoint

-- For a person who already has an account (for example a member of another
-- department). p_user_id comes from a server-verified session; the account
-- must match the invited email and already use two-step verification.
-- Re-activating a revoked membership starts from the invited roles only.
CREATE FUNCTION "identity"."accept_invitation_existing_account"(
  p_token_hash text,
  p_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  invitation app.invitations%ROWTYPE;
  person identity.users%ROWTYPE;
BEGIN
  SELECT * INTO person FROM identity.users AS candidate
  WHERE candidate.id = p_user_id
  FOR UPDATE;
  SELECT * INTO invitation FROM app.invitations AS candidate
  WHERE candidate.token_hash = p_token_hash
  FOR UPDATE;
  IF person.id IS NULL OR invitation.id IS NULL
     OR invitation.accepted_at IS NOT NULL OR invitation.revoked_at IS NOT NULL
     OR invitation.expires_at <= now() THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA02', MESSAGE = 'invalid_invitation';
  END IF;
  IF lower(person.email) <> lower(invitation.email) THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA07', MESSAGE = 'email_mismatch';
  END IF;
  IF NOT person.two_factor_enabled THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA08', MESSAGE = 'two_factor_required';
  END IF;
  PERFORM app.assert_role_combination_allowed(invitation.tenant_id, invitation.roles);
  INSERT INTO app.tenant_memberships AS membership (tenant_id, user_id, status)
  VALUES (invitation.tenant_id, person.id, 'active')
  ON CONFLICT (tenant_id, user_id) DO UPDATE
    SET status = 'active', revoked_at = NULL
    WHERE membership.status = 'revoked';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA04', MESSAGE = 'already_member';
  END IF;
  DELETE FROM app.membership_roles AS stale
  WHERE stale.tenant_id = invitation.tenant_id AND stale.user_id = person.id;
  INSERT INTO app.membership_roles (tenant_id, user_id, role, granted_by)
  SELECT invitation.tenant_id, person.id, granted, invitation.invited_by
  FROM unnest(invitation.roles) AS granted;
  PERFORM app.complete_administrator_handover(invitation.tenant_id, person.id, invitation.roles);
  UPDATE app.invitations AS consumed
  SET accepted_at = now(), accepted_user_id = person.id
  WHERE consumed.tenant_id = invitation.tenant_id AND consumed.id = invitation.id;
  INSERT INTO identity.security_events
    (event_type, tenant_id, actor_user_id, subject_user_id)
  VALUES
    ('invitation_accepted', invitation.tenant_id, person.id, person.id);
  RETURN invitation.tenant_id;
END
$$;
--> statement-breakpoint

CREATE FUNCTION "identity"."active_tenants_for_user"(p_user_id uuid)
RETURNS TABLE (tenant_id uuid, slug text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT tenant.id, tenant.slug, tenant.name
  FROM app.tenant_memberships AS membership
  JOIN app.tenants AS tenant ON tenant.id = membership.tenant_id
  WHERE membership.user_id = p_user_id AND membership.status = 'active'
  ORDER BY tenant.name, tenant.id
$$;
--> statement-breakpoint

-- Self-service events from the sign-in flows. Administrator event types are
-- written only by the administrator functions and cannot be recorded here.
CREATE FUNCTION "identity"."record_security_event"(
  p_event_type text,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  IF p_event_type IS NULL OR p_user_id IS NULL OR p_event_type NOT IN
     ('sign_in', 'password_reset', 'password_changed', 'two_factor_enabled',
      'recovery_codes_regenerated') THEN
    RAISE EXCEPTION USING ERRCODE = 'LWA09', MESSAGE = 'invalid_input';
  END IF;
  INSERT INTO identity.security_events (event_type, actor_user_id, subject_user_id)
  VALUES (p_event_type, p_user_id, p_user_id);
END
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Notices (access policy, "Keeping people informed"): queued with the event so
-- Legal Administrators and the person concerned hear about access changes
-- without anyone writing to them. SECURITY INVOKER: only the definer functions
-- above insert events, so this runs as their owner. Names are copied now;
-- recipients' email addresses are read when the notice is sent.
-- ---------------------------------------------------------------------------

CREATE FUNCTION "identity"."queue_security_notifications"()
RETURNS trigger
LANGUAGE plpgsql
VOLATILE
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  tenant_label text;
  actor_label text;
  subject_label text;
  subject_roles text[];
BEGIN
  SELECT tenant.name INTO tenant_label
  FROM app.tenants AS tenant WHERE tenant.id = NEW.tenant_id;
  SELECT person.display_name INTO actor_label
  FROM identity.users AS person WHERE person.id = NEW.actor_user_id;
  SELECT person.display_name INTO subject_label
  FROM identity.users AS person WHERE person.id = NEW.subject_user_id;

  IF NEW.event_type = 'invitation_accepted' THEN
    SELECT array_agg(role_row.role ORDER BY role_row.role) INTO subject_roles
    FROM app.membership_roles AS role_row
    WHERE role_row.tenant_id = NEW.tenant_id
      AND role_row.user_id = NEW.subject_user_id;
    INSERT INTO identity.notifications
      (event_id, recipient_user_id, kind, tenant_name, subject_display_name, roles)
    SELECT NEW.id, administrator.user_id, 'member_joined', tenant_label,
           subject_label, subject_roles
    FROM app.membership_roles AS administrator
    JOIN app.tenant_memberships AS membership
      ON membership.tenant_id = administrator.tenant_id
     AND membership.user_id = administrator.user_id
     AND membership.status = 'active'
    WHERE administrator.tenant_id = NEW.tenant_id
      AND administrator.role = 'legal_administrator'
      AND administrator.user_id <> NEW.subject_user_id;

  ELSIF NEW.event_type = 'administrator_handover' THEN
    INSERT INTO identity.notifications
      (event_id, recipient_user_id, kind, tenant_name, actor_display_name)
    VALUES
      (NEW.id, NEW.subject_user_id, 'administrator_handover', tenant_label, actor_label);

  ELSIF NEW.event_type IN ('membership_revoked', 'two_factor_reset') THEN
    INSERT INTO identity.notifications
      (event_id, recipient_user_id, kind, tenant_name, actor_display_name,
       subject_display_name)
    SELECT NEW.id, administrator.user_id,
           CASE NEW.event_type
             WHEN 'membership_revoked' THEN 'member_access_revoked'
             ELSE 'member_two_factor_reset'
           END,
           tenant_label, actor_label, subject_label
    FROM app.membership_roles AS administrator
    JOIN app.tenant_memberships AS membership
      ON membership.tenant_id = administrator.tenant_id
     AND membership.user_id = administrator.user_id
     AND membership.status = 'active'
    WHERE administrator.tenant_id = NEW.tenant_id
      AND administrator.role = 'legal_administrator'
      AND administrator.user_id <> NEW.actor_user_id
      AND administrator.user_id <> NEW.subject_user_id;
    -- The person whose access was revoked is not written to: ending someone's
    -- access can be an employment or security matter the department handles.
    IF NEW.event_type = 'two_factor_reset' THEN
      INSERT INTO identity.notifications
        (event_id, recipient_user_id, kind, tenant_name, actor_display_name)
      VALUES
        (NEW.id, NEW.subject_user_id, 'your_two_factor_reset', tenant_label, actor_label);
    END IF;

  ELSIF NEW.event_type IN
        ('password_reset', 'password_changed', 'two_factor_enabled',
         'recovery_codes_regenerated') THEN
    INSERT INTO identity.notifications (event_id, recipient_user_id, kind)
    VALUES (
      NEW.id,
      NEW.subject_user_id,
      CASE NEW.event_type
        WHEN 'two_factor_enabled' THEN 'your_two_factor_enabled'
        WHEN 'recovery_codes_regenerated' THEN 'your_recovery_codes_regenerated'
        ELSE 'your_password_changed'
      END
    );
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."queue_security_notifications"() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER "security_events_queue_notifications"
  AFTER INSERT ON "identity"."security_events"
  FOR EACH ROW EXECUTE FUNCTION "identity"."queue_security_notifications"();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- Function privileges: nothing for PUBLIC; each role gets only its own.
-- ---------------------------------------------------------------------------

REVOKE ALL ON FUNCTION "app"."create_invitation"(text, text, text[], text, timestamptz) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."revoke_invitation"(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."revoke_membership"(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "app"."reset_two_factor"(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."invitation_for_token"(text) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."accept_invitation_new_account"(text, text, text) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."accept_invitation_existing_account"(text, uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."active_tenants_for_user"(uuid) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION "identity"."record_security_event"(text, uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."create_invitation"(text, text, text[], text, timestamptz) TO lw_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."revoke_invitation"(uuid) TO lw_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."revoke_membership"(uuid) TO lw_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "app"."reset_two_factor"(uuid) TO lw_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "identity"."invitation_for_token"(text) TO lw_identity;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "identity"."accept_invitation_new_account"(text, text, text) TO lw_identity;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "identity"."accept_invitation_existing_account"(text, uuid) TO lw_identity;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "identity"."active_tenants_for_user"(uuid) TO lw_identity;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "identity"."record_security_event"(text, uuid) TO lw_identity;
