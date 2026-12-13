-- LW-004: operator two-step verification reset (access policy, "Two-step
-- verification reset"). A Legal Administrator may reset only someone else
-- whose active memberships are all in the administrator's department. For
-- everyone else (a department's only Legal Administrator, or a member of
-- several departments) the documented operator procedure applies: operator
-- tooling (scripts/auth/reset-two-step.ts, run as lw_migrator) removes the
-- authenticator and sessions and records security events with no actor:
--   * one account-level event (tenant_id NULL): the audit record of the
--     operator's action, which notifies the person once;
--   * one event per active department: shown in that department's access
--     activity, and notifying its Legal Administrators other than the person.
--
-- Only the notice trigger changes. Its two_factor_reset rules were written for
-- an acting Legal Administrator, and with no actor they failed silently:
-- "administrator.user_id <> NULL" is never true, so no Legal Administrator was
-- told, and the person would have been notified once per department.
-- Everything else is unchanged from 0003.

CREATE OR REPLACE FUNCTION "identity"."queue_security_notifications"()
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
    -- A department event: its other Legal Administrators. With no actor (an
    -- operator), that is every Legal Administrator except the person.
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
      AND administrator.user_id IS DISTINCT FROM NEW.actor_user_id
      AND administrator.user_id <> NEW.subject_user_id;
    -- The person whose access was revoked is not written to: ending someone's
    -- access can be an employment or security matter the department handles.
    -- The person whose two-step verification was reset is told exactly once:
    -- by a Legal Administrator's event (one department, by rule), or by the
    -- operator's account-level event, never by its per-department events.
    IF NEW.event_type = 'two_factor_reset'
       AND (NEW.actor_user_id IS NOT NULL OR NEW.tenant_id IS NULL) THEN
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
-- CREATE OR REPLACE keeps the function's privileges; restate the 0003 rule.
REVOKE ALL ON FUNCTION "identity"."queue_security_notifications"() FROM PUBLIC;
