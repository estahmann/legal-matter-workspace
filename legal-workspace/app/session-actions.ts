"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signOut } from "@/lib/auth/flows";
import { authServices } from "@/lib/auth/server";
import {
  hasSessionCookie,
  requestHeaders,
  TENANT_COOKIE,
} from "@/lib/auth/session";

/** Ends this session (Better Auth deletes it) and forgets the department. */
export async function signOutAction(): Promise<void> {
  if (await hasSessionCookie()) {
    await signOut(authServices().flows, await requestHeaders());
  }
  (await cookies()).delete(TENANT_COOKIE);
  redirect("/sign-in?notice=signed-out");
}
