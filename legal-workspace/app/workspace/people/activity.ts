import type { SecurityEventType } from "@/lib/db/schema";
import type { ActivityEntry } from "@/lib/identity/admin";

/**
 * One plain sentence per access event for the People page. An event with no
 * actor was created by an operator (the department's first invitation).
 */
export function describeActivity(entry: ActivityEntry): string {
  const actor = entry.actorName ?? "A Legal Workspaces operator";
  const subject = entry.subjectName ?? "someone";
  const sentences: Record<SecurityEventType, string> = {
    invitation_created: `${actor} sent an invitation`,
    invitation_revoked: `${actor} withdrew an invitation`,
    invitation_accepted: `${entry.subjectName ?? entry.actorName ?? "Someone"} joined the department`,
    membership_revoked: `${actor} removed access for ${subject}`,
    two_factor_reset: `${actor} reset two-step verification for ${subject}`,
    administrator_handover: `The Legal Administrator role passed from ${subject} to ${actor}`,
    sign_in: `${actor} signed in`,
    password_reset: `${actor} reset their password`,
    password_changed: `${actor} changed their password`,
    two_factor_enabled: `${actor} turned on two-step verification`,
    recovery_codes_regenerated: `${actor} created new recovery codes`,
  };
  return sentences[entry.eventType];
}
