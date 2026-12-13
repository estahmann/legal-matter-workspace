"use server";

import { redirect } from "next/navigation";
import { clientKey, signInWithPassword } from "@/lib/auth/flows";
import { RATE_RULES } from "@/lib/auth/policy";
import { consumeRateLimit } from "@/lib/auth/rate-limit";
import { authServices, sendQueuedNotices } from "@/lib/auth/server";
import {
  rememberDepartment,
  requestHeaders,
  requireVerified,
} from "@/lib/auth/session";
import { toIdentityError } from "@/lib/identity/errors";
import {
  acceptInvitationWithExistingAccount,
  acceptInvitationWithNewAccount,
} from "@/lib/identity/invitations";
import {
  normalizeDisplayName,
  passwordProblem,
} from "@/lib/identity/validation";

export type AcceptProblem =
  | "invalid_name"
  | "too_short"
  | "too_long"
  | "mismatch"
  | "closed"
  | "account_exists"
  | "already_member"
  | "email_mismatch"
  | "rate_limited";

export interface AcceptState {
  readonly problem: AcceptProblem | null;
}

/** Database refusals people can act on; anything else is unexpected. */
function refusal(error: unknown): AcceptProblem {
  const identityError = toIdentityError(error);
  switch (identityError?.code) {
    case "invalid_invitation":
    case "attorney_administrator_combination":
      return "closed";
    case "account_exists":
      return "account_exists";
    case "already_member":
      return "already_member";
    case "email_mismatch":
      return "email_mismatch";
    case "invalid_input":
      return "invalid_name";
    default:
      throw error;
  }
}

export async function acceptWithNewAccountAction(
  _previous: AcceptState,
  form: FormData,
): Promise<AcceptState> {
  const displayName = normalizeDisplayName(form.get("displayName"));
  const password = form.get("password");
  const confirmation = form.get("confirmation");
  if (displayName === null) return { problem: "invalid_name" };
  if (typeof password !== "string" || typeof confirmation !== "string") {
    return { problem: "too_short" };
  }
  const problem = passwordProblem(password);
  if (problem !== null) return { problem };
  if (password !== confirmation) return { problem: "mismatch" };

  const services = authServices();
  // Accepting creates an account and hashes a password, the costly path, so
  // it is limited per client like signing in.
  const allowed = await consumeRateLimit(
    services.identityDb,
    RATE_RULES.invitationClient,
    clientKey(await requestHeaders(), services.config),
  );
  if (!allowed) return { problem: "rate_limited" };
  let email: string;
  try {
    ({ email } = await acceptInvitationWithNewAccount(services.identityDb, {
      token: form.get("token"),
      displayName,
      password,
    }));
  } catch (error) {
    return { problem: refusal(error) };
  }
  sendQueuedNotices();
  // Sign the new member straight in; with no authenticator yet, this session
  // reaches only the two-step setup page.
  const { outcome } = await signInWithPassword(services.flows, {
    email,
    password,
    headers: await requestHeaders(),
  });
  redirect(
    outcome.kind === "setup_required" ? "/account/two-step-setup" : "/sign-in",
  );
}

export async function acceptWithExistingAccountAction(
  _previous: AcceptState,
  form: FormData,
): Promise<AcceptState> {
  const session = await requireVerified();
  let tenantId: string;
  try {
    ({ tenantId } = await acceptInvitationWithExistingAccount(
      authServices().identityDb,
      {
        token: form.get("token"),
        userId: session.userId,
      },
    ));
  } catch (error) {
    return { problem: refusal(error) };
  }
  sendQueuedNotices();
  await rememberDepartment(tenantId);
  redirect("/workspace");
}
