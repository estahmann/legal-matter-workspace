"use server";

import { changePassword, regenerateRecoveryCodes } from "@/lib/auth/flows";
import { authServices, sendQueuedNotices } from "@/lib/auth/server";
import { requestHeaders, requireVerified } from "@/lib/auth/session";
import { passwordProblem } from "@/lib/identity/validation";

export type ChangePasswordState =
  | { readonly status: "idle" }
  | { readonly status: "changed" }
  | {
      readonly status: "problem";
      readonly problem:
        "wrong_password" | "too_short" | "too_long" | "mismatch";
    };

export async function changePasswordAction(
  _previous: ChangePasswordState,
  form: FormData,
): Promise<ChangePasswordState> {
  const session = await requireVerified();
  const current = form.get("current");
  const password = form.get("password");
  const confirmation = form.get("confirmation");
  if (typeof current !== "string" || current === "") {
    return { status: "problem", problem: "wrong_password" };
  }
  if (typeof password !== "string" || typeof confirmation !== "string") {
    return { status: "problem", problem: "too_short" };
  }
  const problem = passwordProblem(password);
  if (problem !== null) return { status: "problem", problem };
  if (password !== confirmation)
    return { status: "problem", problem: "mismatch" };
  const { outcome } = await changePassword(authServices().flows, {
    currentPassword: current,
    newPassword: password,
    userId: session.userId,
    headers: await requestHeaders(),
  });
  switch (outcome.kind) {
    case "changed":
      sendQueuedNotices();
      return { status: "changed" };
    case "wrong_password":
      return { status: "problem", problem: "wrong_password" };
    case "invalid_password":
      // passwordProblem() mirrors Better Auth's limits; disagreement is a bug.
      throw new Error(
        "Password limits differ between the form check and Better Auth.",
      );
  }
}

export type RecoveryCodesState =
  | { readonly status: "idle" }
  | { readonly status: "wrong_password" }
  | { readonly status: "created"; readonly codes: readonly string[] };

export async function newRecoveryCodesAction(
  _previous: RecoveryCodesState,
  form: FormData,
): Promise<RecoveryCodesState> {
  const session = await requireVerified();
  const password = form.get("password");
  if (typeof password !== "string" || password === "")
    return { status: "wrong_password" };
  const { outcome } = await regenerateRecoveryCodes(authServices().flows, {
    password,
    userId: session.userId,
    headers: await requestHeaders(),
  });
  if (outcome.kind === "wrong_password") return { status: "wrong_password" };
  sendQueuedNotices();
  return { status: "created", codes: outcome.recoveryCodes };
}
