"use server";

import { redirect } from "next/navigation";
import { resetPassword } from "@/lib/auth/flows";
import { authServices, sendQueuedNotices } from "@/lib/auth/server";
import { requestHeaders } from "@/lib/auth/session";
import {
  isPasswordResetToken,
  passwordProblem,
} from "@/lib/identity/validation";

export interface ResetState {
  readonly problem:
    "invalid_link" | "too_short" | "too_long" | "mismatch" | null;
}

export async function resetPasswordAction(
  _previous: ResetState,
  form: FormData,
): Promise<ResetState> {
  const token = form.get("token");
  const password = form.get("password");
  const confirmation = form.get("confirmation");
  if (!isPasswordResetToken(token)) return { problem: "invalid_link" };
  if (typeof password !== "string" || typeof confirmation !== "string") {
    return { problem: "too_short" };
  }
  const problem = passwordProblem(password);
  if (problem !== null) return { problem };
  if (password !== confirmation) return { problem: "mismatch" };
  const { outcome } = await resetPassword(authServices().flows, {
    token,
    newPassword: password,
    headers: await requestHeaders(),
  });
  switch (outcome.kind) {
    case "reset":
      sendQueuedNotices();
      redirect("/sign-in?notice=password-reset");
    case "invalid_link":
      return { problem: "invalid_link" };
    case "invalid_password":
      // passwordProblem() mirrors Better Auth's limits; disagreement is a bug.
      throw new Error(
        "Password limits differ between the form check and Better Auth.",
      );
  }
}
