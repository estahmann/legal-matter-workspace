"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  authServices,
  sendQueuedNotices,
  type AuthServices,
} from "@/lib/auth/server";
import { requireLegalAdministrator, type Workspace } from "@/lib/auth/session";
import {
  resetTwoFactor,
  revokeInvitation,
  revokeMembership,
} from "@/lib/identity/admin";
import { toIdentityError } from "@/lib/identity/errors";
import { createInvitation } from "@/lib/identity/invitations";
import {
  normalizeDisplayName,
  normalizeEmail,
  parseRoleSelection,
} from "@/lib/identity/validation";

export type InviteProblem =
  | "invalid_name"
  | "invalid_email"
  | "no_role"
  | "administrator_attorney"
  | "already_member";

export type InviteState =
  | { readonly status: "idle" }
  | {
      readonly status: "sent";
      readonly email: string;
      readonly emailSent: boolean;
    }
  | {
      readonly status: "problem";
      readonly problem: InviteProblem;
      readonly name: string;
      readonly email: string;
      readonly roles: readonly string[];
    };

function typed(value: FormDataEntryValue | null, limit: number): string {
  return typeof value === "string" ? value.slice(0, limit) : "";
}

export async function inviteAction(
  _previous: InviteState,
  form: FormData,
): Promise<InviteState> {
  const workspace = await requireLegalAdministrator();
  const rawRoles = form.getAll("roles");
  const echo = {
    name: typed(form.get("name"), 200),
    email: typed(form.get("email"), 320),
    roles: rawRoles.filter((role) => typeof role === "string"),
  };
  const problem = (kind: InviteProblem): InviteState => ({
    status: "problem",
    problem: kind,
    ...echo,
  });

  const displayName = normalizeDisplayName(form.get("name"));
  if (displayName === null) return problem("invalid_name");
  const email = normalizeEmail(form.get("email"));
  if (email === null) return problem("invalid_email");
  const selection = parseRoleSelection(rawRoles);
  if ("problem" in selection) {
    return problem(
      selection.problem === "administrator_attorney"
        ? "administrator_attorney"
        : "no_role",
    );
  }

  const services = authServices();
  try {
    const created = await createInvitation(
      services.appDb,
      workspace.context,
      { email, displayName, roles: selection.roles },
      { mailer: services.mailer, baseUrl: services.config.baseUrl },
    );
    refresh();
    return { status: "sent", email, emailSent: created.emailSent };
  } catch (error) {
    switch (toIdentityError(error)?.code) {
      case "already_member":
        return problem("already_member");
      case "attorney_administrator_combination":
        return problem("administrator_attorney");
      case "invalid_input":
        return problem("invalid_name");
      default:
        throw error;
    }
  }
}

/** Outcome codes the People page knows how to explain; nothing else is shown. */
type Done = "invitation-withdrawn" | "access-removed" | "two-step-reset";
type Refused = "changed" | "not-allowed" | "other-department" | "not-confirmed";

function refusedFor(error: unknown): Refused {
  switch (toIdentityError(error)?.code) {
    // The page never offers changes to your own access, so an invalid target
    // means the person or invitation changed after the page was loaded.
    case "invalid_target":
      return "changed";
    case "not_authorized":
      return "not-allowed";
    case "member_of_other_tenant":
      return "other-department";
    default:
      throw error;
  }
}

type AdministratorWork = (
  services: AuthServices,
  context: Workspace["context"],
) => Promise<void>;

/** Runs one administrator change, then reports it on the People page. */
async function administer(work: AdministratorWork, done: Done): Promise<never> {
  const workspace = await requireLegalAdministrator();
  let outcome: string;
  try {
    await work(authServices(), workspace.context);
    sendQueuedNotices();
    outcome = `done=${done}`;
  } catch (error) {
    outcome = `refused=${refusedFor(error)}`;
  }
  redirect(`/workspace/people?${outcome}`);
}

export async function withdrawInvitationAction(form: FormData): Promise<void> {
  await administer(
    (services, context) =>
      revokeInvitation(services.appDb, context, form.get("invitationId")),
    "invitation-withdrawn",
  );
}

export async function removeAccessAction(form: FormData): Promise<void> {
  await administer(
    (services, context) =>
      revokeMembership(services.appDb, context, form.get("userId")),
    "access-removed",
  );
}

export async function resetTwoStepAction(form: FormData): Promise<void> {
  // The access policy requires the administrator to confirm who is asking
  // before a reset; the form will not submit without it, and neither will this.
  if (form.get("identityConfirmed") !== "yes") {
    await requireLegalAdministrator();
    redirect("/workspace/people?refused=not-confirmed");
  }
  await administer(
    (services, context) =>
      resetTwoFactor(services.appDb, context, form.get("userId")),
    "two-step-reset",
  );
}
