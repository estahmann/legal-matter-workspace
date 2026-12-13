"use server";

import { requestPasswordReset } from "@/lib/auth/flows";
import { authServices } from "@/lib/auth/server";
import { requestHeaders } from "@/lib/auth/session";
import { normalizeEmail } from "@/lib/identity/validation";

export type ForgotState =
  | { readonly status: "idle" }
  | { readonly status: "invalid_email"; readonly email: string }
  | { readonly status: "sent"; readonly email: string }
  | { readonly status: "rate_limited"; readonly email: string };

/** Answers the same way whether or not the address has an account. */
export async function forgotPasswordAction(
  _previous: ForgotState,
  form: FormData,
): Promise<ForgotState> {
  const typed = form.get("email");
  const echo = typeof typed === "string" ? typed.slice(0, 320) : "";
  const email = normalizeEmail(typed);
  if (email === null) return { status: "invalid_email", email: echo };
  const { outcome } = await requestPasswordReset(authServices().flows, {
    email,
    headers: await requestHeaders(),
  });
  return outcome.kind === "rate_limited"
    ? { status: "rate_limited", email: echo }
    : { status: "sent", email };
}
