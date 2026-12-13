"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { presentAuthenticatorLink } from "@/lib/auth/authenticator-link";
import { beginTwoFactorSetup, finishTwoFactorSetup } from "@/lib/auth/flows";
import { authServices, sendQueuedNotices } from "@/lib/auth/server";
import { requestHeaders, requireSignedIn } from "@/lib/auth/session";

export type BeginState =
  | { readonly kind: "idle" }
  | { readonly kind: "wrong_password" }
  | {
      readonly kind: "started";
      /** Distinguishes one start from the next, so the confirm step resets. */
      readonly attempt: string;
      readonly totpUri: string;
      readonly qrSize: number;
      readonly qrPath: string;
      readonly manualKey: string;
      readonly recoveryCodes: readonly string[];
    };

export async function beginSetupAction(
  _previous: BeginState,
  form: FormData,
): Promise<BeginState> {
  const session = await requireSignedIn();
  if (session.twoFactorEnabled) redirect("/workspace");
  const password = form.get("password");
  if (typeof password !== "string" || password === "")
    return { kind: "wrong_password" };
  const { outcome } = await beginTwoFactorSetup(authServices().flows, {
    password,
    headers: await requestHeaders(),
  });
  switch (outcome.kind) {
    case "already_enabled":
      redirect("/workspace");
    case "wrong_password":
      return { kind: "wrong_password" };
    case "started":
      return {
        kind: "started",
        attempt: randomUUID(),
        totpUri: outcome.totpUri,
        recoveryCodes: outcome.recoveryCodes,
        ...presentAuthenticatorLink(outcome.totpUri),
      };
  }
}

export interface FinishState {
  readonly kind: "idle" | "invalid_code" | "start_again" | "enabled";
}

export async function finishSetupAction(
  _previous: FinishState,
  form: FormData,
): Promise<FinishState> {
  await requireSignedIn();
  const code = form.get("code");
  if (typeof code !== "string" || code.trim() === "" || code.length > 64) {
    return { kind: "invalid_code" };
  }
  const { outcome } = await finishTwoFactorSetup(authServices().flows, {
    code,
    headers: await requestHeaders(),
  });
  if (outcome.kind === "enabled") sendQueuedNotices();
  return { kind: outcome.kind };
}
