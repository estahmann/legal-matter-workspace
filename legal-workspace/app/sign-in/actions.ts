"use server";

import { redirect } from "next/navigation";
import { signInWithPassword, verifySignInCode } from "@/lib/auth/flows";
import { authServices } from "@/lib/auth/server";
import { requestHeaders } from "@/lib/auth/session";
import { normalizeEmail } from "@/lib/identity/validation";
import type { SignInProblem } from "./messages";

export interface SignInState {
  readonly problem: SignInProblem | null;
  /** What the person typed, so a failed attempt keeps it. */
  readonly email: string;
}

const MAX_CODE_LENGTH = 64;

export async function signInAction(
  _previous: SignInState,
  form: FormData,
): Promise<SignInState> {
  const typed = form.get("email");
  const password = form.get("password");
  const email = normalizeEmail(typed);
  const echo = typeof typed === "string" ? typed.slice(0, 320) : "";
  // An address that cannot exist gets the same answer as a wrong password.
  if (email === null || typeof password !== "string" || password === "") {
    return { problem: "invalid_credentials", email: echo };
  }
  const { outcome } = await signInWithPassword(authServices().flows, {
    email,
    password,
    headers: await requestHeaders(),
  });
  switch (outcome.kind) {
    case "code_required":
      redirect("/sign-in/verify");
    case "setup_required":
      redirect("/account/two-step-setup");
    case "invalid_credentials":
    case "rate_limited":
      return { problem: outcome.kind, email: echo };
  }
}

export interface CodeState {
  readonly problem: SignInProblem | null;
}

export async function verifyCodeAction(
  _previous: CodeState,
  form: FormData,
): Promise<CodeState> {
  const code = form.get("code");
  const codeKind = form.get("codeKind");
  if (
    typeof code !== "string" ||
    code.trim() === "" ||
    code.length > MAX_CODE_LENGTH ||
    (codeKind !== "authenticator" && codeKind !== "recovery")
  ) {
    return { problem: "invalid_code" };
  }
  const { outcome } = await verifySignInCode(authServices().flows, {
    code,
    codeKind,
    headers: await requestHeaders(),
  });
  if (outcome.kind === "signed_in") redirect("/workspace");
  return { problem: outcome.kind };
}
