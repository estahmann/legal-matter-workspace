/**
 * Authentication guards for pages and server actions (LW-004). This is the
 * data access layer's front door: every protected page and every server
 * action calls one of these, because rendering a form is not a security
 * boundary (anyone can post to an action).
 *
 *   currentSession()     verified session or null (cached per request)
 *   requireSignedIn()    any session, even before two-step setup
 *   requireVerified()    a session for an account that uses two-step
 *                        verification; others go to the setup page
 *   resolveWorkspace()   the department to work in, from active memberships
 *   requireWorkspace()   a ready workspace, or back to /workspace to choose
 *
 * The department cookie only expresses a preference: it is checked against
 * the person's active memberships on every request, and withTenantContext
 * re-verifies membership in the database for every transaction.
 */
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import type { LegalRole } from "../db/schema";
import type { TenantContextRequest } from "../db/tenant-context";
import { currentRoles } from "../identity/admin";
import { readString } from "../identity/rows";
import { verifySession, type VerifiedSession } from "./flows";
import { authServices } from "./server";

export const TENANT_COOKIE = "lw_tenant";
const SESSION_COOKIES = ["lw.session_token", "__Secure-lw.session_token"];
const CHALLENGE_COOKIES = ["lw.two_factor", "__Secure-lw.two_factor"];

/**
 * Request headers as a mutable copy, for Better Auth's server API. The Cookie
 * header is rebuilt from cookies(), not copied: after a server action changes
 * cookies (Better Auth replaces the session when two-step verification is
 * turned on or a password changes), Next re-renders the page in the same
 * request, and only cookies() reflects the new session. Copying the raw
 * header would present the replaced, deleted session and sign the person out.
 */
export async function requestHeaders(): Promise<Headers> {
  const copy = new Headers(await headers());
  const pairs = (await cookies())
    .getAll()
    .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`);
  if (pairs.length === 0) copy.delete("cookie");
  else copy.set("cookie", pairs.join("; "));
  return copy;
}

/** True when the request carries a session cookie (not yet verified). */
export async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  return SESSION_COOKIES.some((name) => jar.has(name));
}

export const currentSession = cache(
  async (): Promise<VerifiedSession | null> => {
    if (!(await hasSessionCookie())) return null;
    return verifySession(authServices().flows, await requestHeaders());
  },
);

/** True while a sign-in is waiting for its code step. */
export async function hasSignInChallenge(): Promise<boolean> {
  const jar = await cookies();
  return CHALLENGE_COOKIES.some((name) => jar.has(name));
}

export async function requireSignedIn(): Promise<VerifiedSession> {
  const session = await currentSession();
  if (session === null) redirect("/sign-in");
  return session;
}

export async function requireVerified(): Promise<VerifiedSession> {
  const session = await requireSignedIn();
  if (!session.twoFactorEnabled) redirect("/account/two-step-setup");
  return session;
}

export interface Department {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
}

export interface Workspace {
  readonly session: VerifiedSession;
  readonly department: Department;
  readonly departments: readonly Department[];
  readonly roles: readonly LegalRole[];
  readonly context: TenantContextRequest;
}

export type WorkspaceResolution =
  | { readonly kind: "ready"; readonly workspace: Workspace }
  | {
      readonly kind: "choose";
      readonly session: VerifiedSession;
      readonly departments: readonly Department[];
    }
  | { readonly kind: "none"; readonly session: VerifiedSession };

/** The departments where this person has an active membership. */
export async function activeDepartments(userId: string): Promise<Department[]> {
  const result = await authServices().identityDb.execute(
    sql`select tenant_id, slug, name from identity.active_tenants_for_user(${userId}::uuid)`,
  );
  return result.rows.map((row) => ({
    id: readString(row, "tenant_id"),
    slug: readString(row, "slug"),
    name: readString(row, "name"),
  }));
}

export const resolveWorkspace = cache(
  async (): Promise<WorkspaceResolution> => {
    const session = await requireVerified();
    const departments = await activeDepartments(session.userId);
    if (departments.length === 0) return { kind: "none", session };
    const preferred = (await cookies()).get(TENANT_COOKIE)?.value;
    const department =
      departments.find((candidate) => candidate.id === preferred) ??
      (departments.length === 1 ? departments[0] : undefined);
    if (department === undefined)
      return { kind: "choose", session, departments };
    const context = { userId: session.userId, tenantId: department.id };
    const roles = await currentRoles(authServices().appDb, context);
    return {
      kind: "ready",
      workspace: { session, department, departments, roles, context },
    };
  },
);

/**
 * For server actions: remember which department to open next time. Only a
 * preference; resolveWorkspace() checks it against active memberships.
 */
export async function rememberDepartment(tenantId: string): Promise<void> {
  (await cookies()).set(TENANT_COOKIE, tenantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: authServices().config.secureCookies,
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
}

export async function requireWorkspace(): Promise<Workspace> {
  const resolution = await resolveWorkspace();
  if (resolution.kind !== "ready") redirect("/workspace");
  return resolution.workspace;
}

export async function requireLegalAdministrator(): Promise<Workspace> {
  const workspace = await requireWorkspace();
  if (!workspace.roles.includes("legal_administrator")) redirect("/workspace");
  return workspace;
}
