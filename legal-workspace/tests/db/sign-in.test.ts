/**
 * LW-004 sign-in tests against the real PostgreSQL test database.
 *
 * Flows run through lib/auth/flows.ts and the identity services exactly as
 * the server actions call them, connected as lw_identity and lw_app. The
 * privileged lw_migrator connection only arranges state (for example ageing
 * a session) and observes ground truth. Authenticator codes come from an
 * independent RFC 6238 implementation below, not from Better Auth, so the
 * tests also show that a standard authenticator app interoperates.
 */
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import type { AuthConfig } from "../../lib/auth/config";
import { createAuth } from "../../lib/auth/create-auth";
import {
  beginTwoFactorSetup,
  changePassword,
  finishTwoFactorSetup,
  regenerateRecoveryCodes,
  requestPasswordReset,
  resetPassword,
  signInWithPassword,
  signOut,
  verifySession,
  verifySignInCode,
  type FlowDependencies,
} from "../../lib/auth/flows";
import { MemoryMailer } from "../../lib/auth/mailer";
import { fixtureTenants, fixtureUsers } from "../../lib/db/fixtures";
import {
  createIdentityDatabase,
  createRuntimeDatabase,
} from "../../lib/db/pool";
import * as schema from "../../lib/db/schema";
import {
  legalRoles,
  notificationKinds,
  securityEventTypes,
} from "../../lib/db/schema";
import {
  loadPeopleOverview,
  resetTwoFactor,
  revokeMembership,
} from "../../lib/identity/admin";
import {
  BootstrapError,
  createBootstrapInvitation,
} from "../../lib/identity/bootstrap";
import { toIdentityError } from "../../lib/identity/errors";
import {
  acceptInvitationWithNewAccount,
  createInvitation,
  describeInvitation,
} from "../../lib/identity/invitations";
import { dispatchNotifications } from "../../lib/identity/notifications";
import {
  OperatorResetError,
  operatorResetTwoFactor,
} from "../../lib/identity/operator-reset";
import { hashToken } from "../../lib/identity/tokens";
import { DATABASE_NAMES, connectionConfig } from "../../scripts/db/config";

const database = DATABASE_NAMES.test;
const harborview = fixtureTenants.harborview.id;
const { avery, casey, morgan } = fixtureUsers;
const averyAtHarborview = { userId: avery.id, tenantId: harborview };
const baseUrl = "http://127.0.0.1:3000";

const identity = createIdentityDatabase({
  ...connectionConfig("identity", database),
  max: 2,
});
const app = createRuntimeDatabase({
  ...connectionConfig("app", database),
  max: 2,
});
const migrator = new pg.Pool({
  ...connectionConfig("migrator", database),
  max: 1,
});
const migratorDb = drizzle(migrator, { schema });
const appRole = new pg.Pool({ ...connectionConfig("app", database), max: 1 });
const identityRole = new pg.Pool({
  ...connectionConfig("identity", database),
  max: 1,
});

const config: AuthConfig = {
  secret: randomBytes(32).toString("base64url"),
  baseUrl,
  secureCookies: false,
  trustedClientIpHeader: null,
  mailboxDirectory: "/nonexistent",
};
const mailer = new MemoryMailer();
const auth = createAuth({ config, db: identity.db, mailer });
const deps: FlowDependencies = { auth, identityDb: identity.db, config };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** RFC 6238 TOTP (SHA-1, 6 digits, 30-second steps) from an otpauth URI. */
function totp(uri: string, at: number = Date.now()): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of secret.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(character);
    assert.ok(index >= 0, "secret is base32");
    bits += index.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 0x0f;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return value.toString().padStart(6, "0");
}

/** A six-digit code that is wrong for the previous, current and next step. */
function wrongCode(uri: string): string {
  const valid = new Set(
    [-30_000, 0, 30_000].map((shift) => totp(uri, Date.now() + shift)),
  );
  for (let candidate = 0; ; candidate += 1) {
    const code = candidate.toString().padStart(6, "0");
    if (!valid.has(code)) return code;
  }
}

/** Minimal cookie jar: applies Set-Cookie headers and produces Cookie. */
class Browser {
  private readonly cookies = new Map<string, string>();

  apply(headers: Headers | null): void {
    for (const line of headers?.getSetCookie() ?? []) {
      const [pair = "", ...attributes] = line.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((attribute) => {
        const [key = "", raw = ""] = attribute.trim().split("=");
        return (
          (key.toLowerCase() === "max-age" && Number(raw) <= 0) ||
          (key.toLowerCase() === "expires" && Date.parse(raw) <= Date.now())
        );
      });
      if (expired || value === "") this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  headers(): Headers {
    const headers = new Headers({ origin: baseUrl });
    const cookie = [...this.cookies]
      .map(([name, value]) => `${name}=${value}`)
      .join("; ");
    if (cookie !== "") headers.set("cookie", cookie);
    return headers;
  }

  has(name: string): boolean {
    return this.cookies.has(name);
  }
}

function linkToken(text: string, path: string): string {
  const match = new RegExp(`${path}\\?token=([A-Za-z0-9_-]+)`).exec(text);
  assert.ok(match?.[1], `email contains a ${path} link`);
  return match[1];
}

function lastEmailTo(address: string) {
  const email = mailer.sent.findLast((message) => message.to === address);
  assert.ok(email, `an email was sent to ${address}`);
  return email;
}

/** PostgreSQL SQLSTATE from a pg error. */
async function rejectsWithState(
  operation: Promise<unknown>,
  state: string,
): Promise<void> {
  await assert.rejects(operation, (error: unknown) => {
    assert.ok(error instanceof Error && "code" in error, "a database error");
    assert.equal(error.code, state);
    return true;
  });
}

async function rejectsWithIdentityCode(
  operation: Promise<unknown>,
  code: string,
): Promise<void> {
  await assert.rejects(operation, (error: unknown) => {
    assert.equal(toIdentityError(error)?.code, code);
    return true;
  });
}

const password = "correct horse battery staple";

interface Member {
  readonly email: string;
  readonly userId: string;
  readonly totpUri: string;
  readonly recoveryCodes: readonly string[];
}

/** Invites, accepts and completes two-step setup for a new Harborview member. */
async function enrolMember(
  email: string,
  displayName: string,
): Promise<Member> {
  await createInvitation(
    app.db,
    averyAtHarborview,
    { email, displayName, roles: ["paralegal"] },
    { mailer, baseUrl },
  );
  const token = linkToken(lastEmailTo(email).text, "/invitation");
  const { userId } = await acceptInvitationWithNewAccount(identity.db, {
    token,
    displayName,
    password,
  });
  const browser = new Browser();
  const signIn = await signInWithPassword(deps, {
    email,
    password,
    headers: browser.headers(),
  });
  assert.equal(signIn.outcome.kind, "setup_required");
  browser.apply(signIn.headers);
  const started = await beginTwoFactorSetup(deps, {
    password,
    headers: browser.headers(),
  });
  assert.equal(started.outcome.kind, "started");
  if (started.outcome.kind !== "started") throw new Error("unreachable");
  browser.apply(started.headers);
  const finished = await finishTwoFactorSetup(deps, {
    code: totp(started.outcome.totpUri),
    headers: browser.headers(),
  });
  assert.equal(finished.outcome.kind, "enabled");
  return {
    email,
    userId,
    totpUri: started.outcome.totpUri,
    recoveryCodes: started.outcome.recoveryCodes,
  };
}

/**
 * Arranges that this person's earlier codes were used long ago, so the
 * current code is fresh; the replay test deliberately skips this.
 */
async function forgetUsedCodes(userId: string): Promise<void> {
  await migrator.query(
    "update identity.used_authenticator_codes set used_at = used_at - interval '1 hour' where user_id = $1",
    [userId],
  );
}

/** Password step, then one code; returns the outcome and the browser. */
async function signInWithCode(
  member: Member,
  code: string,
  userPassword = password,
) {
  const browser = new Browser();
  const first = await signInWithPassword(deps, {
    email: member.email,
    password: userPassword,
    headers: browser.headers(),
  });
  assert.equal(first.outcome.kind, "code_required");
  browser.apply(first.headers);
  const second = await verifySignInCode(deps, {
    code,
    codeKind: "authenticator",
    headers: browser.headers(),
  });
  browser.apply(second.headers);
  return { outcome: second.outcome, browser };
}

/** Password then a fresh authenticator code; returns the signed-in browser. */
async function signInFully(
  member: Member,
  userPassword = password,
): Promise<Browser> {
  await forgetUsedCodes(member.userId);
  const { outcome, browser } = await signInWithCode(
    member,
    totp(member.totpUri),
    userPassword,
  );
  assert.equal(outcome.kind, "signed_in");
  return browser;
}

async function sessionCount(userId: string): Promise<number> {
  const result = await migrator.query<{ count: number }>(
    "select count(*)::int as count from identity.sessions where user_id = $1",
    [userId],
  );
  return result.rows[0]?.count ?? -1;
}

async function deliverNotices(): Promise<void> {
  await dispatchNotifications(identity.db, mailer);
}

before(async () => {
  await migrator.query("select 1");
});

beforeEach(async () => {
  // Abuse counters are per client; tests share the "local" client.
  await migrator.query("delete from identity.rate_limits");
});

after(async () => {
  await Promise.all([
    identity.pool.end(),
    app.pool.end(),
    migrator.end(),
    appRole.end(),
    identityRole.end(),
  ]);
});

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

describe("invitations", () => {
  test("a Legal Administrator invites a person and only the token digest is stored", async () => {
    const email = "riley.okafor@harborview.example.test";
    const created = await createInvitation(
      app.db,
      { userId: avery.id, tenantId: harborview },
      {
        email,
        displayName: "Riley Okafor",
        roles: ["paralegal", "leadership"],
      },
      { mailer, baseUrl },
    );
    assert.equal(created.emailSent, true);
    const message = lastEmailTo(email);
    assert.equal(message.subject, "You're invited to Legal Workspaces");
    assert.match(message.text, /as Paralegal and Leadership/);
    assert.match(message.text, /expires on .+ UTC/);
    const token = linkToken(message.text, "/invitation");

    const stored = await migrator.query<{
      token_hash: string;
      roles: string[];
    }>("select token_hash, roles from app.invitations where id = $1", [
      created.invitationId,
    ]);
    assert.equal(stored.rows[0]?.token_hash, hashToken(token));
    assert.notEqual(stored.rows[0]?.token_hash, token);
    assert.deepEqual(stored.rows[0]?.roles, ["leadership", "paralegal"]);

    const view = await describeInvitation(identity.db, token);
    assert.equal(view.status, "pending");
  });

  test("people who are not Legal Administrators cannot invite", async () => {
    await rejectsWithIdentityCode(
      createInvitation(
        app.db,
        { userId: casey.id, tenantId: harborview },
        {
          email: "someone.else@harborview.example.test",
          displayName: "Someone Else",
          roles: ["paralegal"],
        },
        { mailer, baseUrl },
      ),
      "not_authorized",
    );
  });

  test("an in-app invitation can never combine Legal Administrator and Attorney", async () => {
    await rejectsWithIdentityCode(
      createInvitation(
        app.db,
        { userId: avery.id, tenantId: harborview },
        {
          email: "dana.moss@harborview.example.test",
          displayName: "Dana Moss",
          roles: ["legal_administrator", "attorney"],
        },
        { mailer, baseUrl },
      ),
      "attorney_administrator_combination",
    );
  });

  test("an invitation is accepted once, and the Legal Administrators are told", async () => {
    const email = "riley.okafor@harborview.example.test";
    const token = linkToken(lastEmailTo(email).text, "/invitation");
    const accepted = await acceptInvitationWithNewAccount(identity.db, {
      token,
      displayName: "Riley Okafor",
      password,
    });
    assert.equal(accepted.email, email);
    await rejectsWithIdentityCode(
      acceptInvitationWithNewAccount(identity.db, {
        token,
        displayName: "Riley Okafor",
        password,
      }),
      "invalid_invitation",
    );
    assert.equal(
      (await describeInvitation(identity.db, token)).status,
      "accepted",
    );

    const result = await dispatchNotifications(identity.db, mailer);
    assert.ok(result.sent >= 1);
    const notice = lastEmailTo(avery.email);
    assert.equal(notice.subject, "A new member joined Legal Workspaces");
    assert.match(notice.text, /Riley Okafor accepted their invitation/);
    assert.match(notice.text, /as Paralegal and Leadership/);
    assert.doesNotMatch(notice.text, /https?:\/\//);
  });

  test("an expired or withdrawn invitation cannot be accepted", async () => {
    const invite = async (email: string, displayName: string) => {
      await createInvitation(
        app.db,
        averyAtHarborview,
        { email, displayName, roles: ["paralegal"] },
        { mailer, baseUrl },
      );
      return linkToken(lastEmailTo(email).text, "/invitation");
    };
    const accept = (token: string, displayName: string) =>
      acceptInvitationWithNewAccount(identity.db, {
        token,
        displayName,
        password,
      });

    const lateToken = await invite(
      "noor.haddad@harborview.example.test",
      "Noor Haddad",
    );
    await migrator.query(
      // As if sent 8 days ago: invitations last 7 days.
      "update app.invitations set created_at = now() - interval '8 days', expires_at = now() - interval '1 day' where token_hash = $1",
      [hashToken(lateToken)],
    );
    assert.equal(
      (await describeInvitation(identity.db, lateToken)).status,
      "expired",
    );
    await rejectsWithIdentityCode(
      accept(lateToken, "Noor Haddad"),
      "invalid_invitation",
    );

    // A second invitation to the same person replaces the first one.
    const firstToken = await invite(
      "quinn.baker@harborview.example.test",
      "Quinn Baker",
    );
    const secondToken = await invite(
      "quinn.baker@harborview.example.test",
      "Quinn Baker",
    );
    assert.equal(
      (await describeInvitation(identity.db, firstToken)).status,
      "revoked",
    );
    await rejectsWithIdentityCode(
      accept(firstToken, "Quinn Baker"),
      "invalid_invitation",
    );
    await accept(secondToken, "Quinn Baker");

    const accounts = await migrator.query(
      "select 1 from identity.users where lower(email) = $1",
      ["noor.haddad@harborview.example.test"],
    );
    assert.equal(accounts.rowCount, 0, "no account was created");
  });
});

// ---------------------------------------------------------------------------
// Sign-in and two-step verification
// ---------------------------------------------------------------------------

describe("sign-in and two-step verification", () => {
  let member: Member;

  test("a new member signs in with a password and must set up two-step verification", async () => {
    const browser = new Browser();
    const email = "riley.okafor@harborview.example.test";
    const wrong = await signInWithPassword(deps, {
      email,
      password: "not the password at all",
      headers: browser.headers(),
    });
    assert.equal(wrong.outcome.kind, "invalid_credentials");
    const unknown = await signInWithPassword(deps, {
      email: "nobody@harborview.example.test",
      password,
      headers: browser.headers(),
    });
    assert.equal(unknown.outcome.kind, "invalid_credentials");

    const signedIn = await signInWithPassword(deps, {
      email,
      password,
      headers: browser.headers(),
    });
    assert.equal(signedIn.outcome.kind, "setup_required");
    browser.apply(signedIn.headers);
    const session = await verifySession(deps, browser.headers());
    assert.equal(session?.twoFactorEnabled, false);

    const refused = await beginTwoFactorSetup(deps, {
      password: "not the password at all",
      headers: browser.headers(),
    });
    assert.equal(refused.outcome.kind, "wrong_password");
    const started = await beginTwoFactorSetup(deps, {
      password,
      headers: browser.headers(),
    });
    if (started.outcome.kind !== "started") assert.fail(started.outcome.kind);
    browser.apply(started.headers);
    assert.equal(started.outcome.recoveryCodes.length, 10);
    assert.match(
      started.outcome.totpUri,
      /^otpauth:\/\/totp\/Legal%20Workspaces:/,
    );
    assert.equal(
      new URL(started.outcome.totpUri).searchParams.get("issuer"),
      "Legal Workspaces",
    );

    const bad = await finishTwoFactorSetup(deps, {
      code: wrongCode(started.outcome.totpUri),
      headers: browser.headers(),
    });
    assert.equal(bad.outcome.kind, "invalid_code");
    const good = await finishTwoFactorSetup(deps, {
      code: totp(started.outcome.totpUri),
      headers: browser.headers(),
    });
    assert.equal(good.outcome.kind, "enabled");
    browser.apply(good.headers);
    const upgraded = await verifySession(deps, browser.headers());
    assert.equal(upgraded?.twoFactorEnabled, true);
    assert.notEqual(
      upgraded?.sessionId,
      session?.sessionId,
      "the session was replaced",
    );

    member = {
      email,
      userId: upgraded?.userId ?? "",
      totpUri: started.outcome.totpUri,
      recoveryCodes: started.outcome.recoveryCodes,
    };
  });

  test("turning on two-step verification ends sessions that used the password alone", async () => {
    const other = "parker.lane@harborview.example.test";
    await createInvitation(
      app.db,
      averyAtHarborview,
      { email: other, displayName: "Parker Lane", roles: ["paralegal"] },
      { mailer, baseUrl },
    );
    await acceptInvitationWithNewAccount(identity.db, {
      token: linkToken(lastEmailTo(other).text, "/invitation"),
      displayName: "Parker Lane",
      password,
    });
    const deviceA = new Browser();
    const deviceB = new Browser();
    for (const device of [deviceA, deviceB]) {
      const result = await signInWithPassword(deps, {
        email: other,
        password,
        headers: device.headers(),
      });
      assert.equal(result.outcome.kind, "setup_required");
      device.apply(result.headers);
    }
    const started = await beginTwoFactorSetup(deps, {
      password,
      headers: deviceA.headers(),
    });
    if (started.outcome.kind !== "started") assert.fail(started.outcome.kind);
    deviceA.apply(started.headers);
    const finished = await finishTwoFactorSetup(deps, {
      code: totp(started.outcome.totpUri),
      headers: deviceA.headers(),
    });
    assert.equal(finished.outcome.kind, "enabled");
    deviceA.apply(finished.headers);
    assert.equal(
      (await verifySession(deps, deviceA.headers()))?.twoFactorEnabled,
      true,
    );
    assert.equal(
      await verifySession(deps, deviceB.headers()),
      null,
      "device B is signed out",
    );
  });

  test("signing in again needs the password and then an authenticator code", async () => {
    const browser = await signInFully(member);
    const session = await verifySession(deps, browser.headers());
    assert.equal(session?.userId, member.userId);
    assert.equal(session?.twoFactorEnabled, true);
  });

  test("a recovery code signs in once", async () => {
    const code = member.recoveryCodes[0] ?? "";
    for (const expected of ["signed_in", "invalid_code"] as const) {
      const browser = new Browser();
      const first = await signInWithPassword(deps, {
        email: member.email,
        password,
        headers: browser.headers(),
      });
      browser.apply(first.headers);
      const second = await verifySignInCode(deps, {
        code,
        codeKind: "recovery",
        headers: browser.headers(),
      });
      assert.equal(second.outcome.kind, expected);
    }
  });

  test("signing out ends the session", async () => {
    const browser = await signInFully(member);
    const out = await signOut(deps, browser.headers());
    browser.apply(out.headers);
    assert.equal(await verifySession(deps, browser.headers()), null);
  });

  test("an authenticator code is accepted only once while it is valid", async () => {
    await forgetUsedCodes(member.userId);
    const code = totp(member.totpUri);
    const first = await signInWithCode(member, code);
    assert.equal(first.outcome.kind, "signed_in");
    const before = await sessionCount(member.userId);
    const replay = await signInWithCode(member, code);
    // The challenge is spent, so the person must start again from the password.
    assert.equal(replay.outcome.kind, "start_again");
    assert.equal(
      await sessionCount(member.userId),
      before,
      "the replay left no session",
    );
    assert.equal(await verifySession(deps, replay.browser.headers()), null);
    assert.equal(
      replay.browser.headers().get("cookie")?.includes("session_token=") ??
        false,
      false,
      "the replayed session's cookie is expired",
    );
  });

  test("new recovery codes replace the old ones and need the password", async () => {
    const browser = await signInFully(member);
    const refused = await regenerateRecoveryCodes(deps, {
      password: "not the password at all",
      userId: member.userId,
      headers: browser.headers(),
    });
    assert.equal(refused.outcome.kind, "wrong_password");
    const created = await regenerateRecoveryCodes(deps, {
      password,
      userId: member.userId,
      headers: browser.headers(),
    });
    if (created.outcome.kind !== "created") assert.fail(created.outcome.kind);
    assert.equal(created.outcome.recoveryCodes.length, 10);
    const oldCode = member.recoveryCodes[1] ?? "";
    const newCode = created.outcome.recoveryCodes[0] ?? "";
    for (const [code, expected] of [
      [oldCode, "invalid_code"],
      [newCode, "signed_in"],
    ] as const) {
      const attempt = new Browser();
      const first = await signInWithPassword(deps, {
        email: member.email,
        password,
        headers: attempt.headers(),
      });
      attempt.apply(first.headers);
      const second = await verifySignInCode(deps, {
        code,
        codeKind: "recovery",
        headers: attempt.headers(),
      });
      assert.equal(second.outcome.kind, expected);
    }
    await deliverNotices();
    assert.equal(
      lastEmailTo(member.email).subject,
      "You have new recovery codes",
    );
  });
});

// ---------------------------------------------------------------------------
// Abuse limits
// ---------------------------------------------------------------------------

describe("abuse limits", () => {
  test("repeated password attempts for one account are limited before the password is checked", async () => {
    const member = await enrolMember(
      "drew.castillo@harborview.example.test",
      "Drew Castillo",
    );
    await migrator.query("delete from identity.rate_limits");
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const wrong = await signInWithPassword(deps, {
        email: member.email,
        password: `wrong password number ${attempt}`,
        headers: new Browser().headers(),
      });
      assert.equal(wrong.outcome.kind, "invalid_credentials");
    }
    const limited = await signInWithPassword(deps, {
      email: member.email,
      password,
      headers: new Browser().headers(),
    });
    assert.equal(limited.outcome.kind, "rate_limited");
    const stored = await migrator.query<{ key: string }>(
      "select key from identity.rate_limits",
    );
    for (const row of stored.rows) {
      assert.doesNotMatch(row.key, /@/, "no raw email address is stored");
    }
  });

  test("ten wrong codes lock two-step verification, even for a right code", async () => {
    const member = await enrolMember(
      "kai.brennan@harborview.example.test",
      "Kai Brennan",
    );
    await forgetUsedCodes(member.userId);
    const wrong = wrongCode(member.totpUri);
    for (let round = 0; round < 2; round += 1) {
      const browser = new Browser();
      const first = await signInWithPassword(deps, {
        email: member.email,
        password,
        headers: browser.headers(),
      });
      browser.apply(first.headers);
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const result = await verifySignInCode(deps, {
          code: wrong,
          codeKind: "authenticator",
          headers: browser.headers(),
        });
        assert.ok(
          ["invalid_code", "locked"].includes(result.outcome.kind),
          result.outcome.kind,
        );
      }
    }
    const { outcome } = await signInWithCode(member, totp(member.totpUri));
    assert.equal(outcome.kind, "locked");
    const locked = await migrator.query<{ locked: boolean }>(
      "select locked_until > now() as locked from identity.two_factors where user_id = $1",
      [member.userId],
    );
    assert.equal(locked.rows[0]?.locked, true);
  });
});

// ---------------------------------------------------------------------------
// Session limits and revocation
// ---------------------------------------------------------------------------

describe("session limits and revocation", () => {
  let member: Member;

  before(async () => {
    member = await enrolMember(
      "sam.whitfield@harborview.example.test",
      "Sam Whitfield",
    );
  });

  test("activity keeps a session alive and is recorded at most once a minute", async () => {
    const browser = await signInFully(member);
    const session = await verifySession(deps, browser.headers());
    assert.ok(session);
    await migrator.query(
      "update identity.sessions set last_active_at = now() - interval '29 minutes' where id = $1",
      [session.sessionId],
    );
    assert.ok(await verifySession(deps, browser.headers()));
    const touched = await migrator.query<{ recent: boolean }>(
      "select last_active_at > now() - interval '1 minute' as recent from identity.sessions where id = $1",
      [session.sessionId],
    );
    assert.equal(touched.rows[0]?.recent, true);
  });

  test("a session ends after 30 minutes without activity and cannot be reused", async () => {
    const browser = await signInFully(member);
    const session = await verifySession(deps, browser.headers());
    assert.ok(session);
    await migrator.query(
      "update identity.sessions set last_active_at = now() - interval '31 minutes' where id = $1",
      [session.sessionId],
    );
    assert.equal(await verifySession(deps, browser.headers()), null);
    const remaining = await migrator.query(
      "select 1 from identity.sessions where id = $1",
      [session.sessionId],
    );
    assert.equal(remaining.rowCount, 0, "the ended session was deleted");
    assert.equal(await verifySession(deps, browser.headers()), null);
  });

  test("a session ends 8 hours after sign-in, however active", async () => {
    const browser = await signInFully(member);
    const session = await verifySession(deps, browser.headers());
    assert.ok(session);
    await migrator.query(
      "update identity.sessions set created_at = now() - interval '8 hours 1 second' where id = $1",
      [session.sessionId],
    );
    assert.equal(await verifySession(deps, browser.headers()), null);
  });

  test("an administrator can reset another member's two-step verification only within the rules", async () => {
    const jamie = await enrolMember(
      "jamie.ortiz@harborview.example.test",
      "Jamie Ortiz",
    );
    const browser = await signInFully(jamie);
    await resetTwoFactor(app.db, averyAtHarborview, jamie.userId);
    assert.equal(
      await verifySession(deps, browser.headers()),
      null,
      "sessions ended",
    );
    const state = await migrator.query<{ enabled: boolean; factors: number }>(
      `select person.two_factor_enabled as enabled,
              (select count(*)::int from identity.two_factors where user_id = person.id) as factors
       from identity.users as person where person.id = $1`,
      [jamie.userId],
    );
    assert.deepEqual(state.rows[0], { enabled: false, factors: 0 });
    const again = await signInWithPassword(deps, {
      email: jamie.email,
      password,
      headers: new Browser().headers(),
    });
    assert.equal(
      again.outcome.kind,
      "setup_required",
      "a new authenticator is required",
    );
    await deliverNotices();
    const notice = lastEmailTo(jamie.email);
    assert.equal(notice.subject, "Your two-step verification was reset");
    assert.match(notice.text, /Avery Quinn reset two-step verification/);

    await rejectsWithIdentityCode(
      resetTwoFactor(app.db, averyAtHarborview, avery.id),
      "invalid_target",
    );
    await rejectsWithIdentityCode(
      resetTwoFactor(app.db, averyAtHarborview, casey.id),
      "member_of_other_tenant",
    );
    await rejectsWithIdentityCode(
      resetTwoFactor(
        app.db,
        { userId: casey.id, tenantId: harborview },
        jamie.userId,
      ),
      "not_authorized",
    );
  });

  test("an operator resets a member of two departments, and each department's Legal Administrator is told", async () => {
    const dana = await enrolMember(
      "dana.whitlock@harborview.example.test",
      "Dana Whitlock",
    );
    const browser = await signInFully(dana);
    // Arrange a second, active membership, as an accepted Alderbrook
    // invitation would leave it.
    const alderbrook = fixtureTenants.alderbrook.id;
    await migrator.query(
      "insert into app.tenant_memberships (tenant_id, user_id, status) values ($1, $2, 'active')",
      [alderbrook, dana.userId],
    );
    await migrator.query(
      "insert into app.membership_roles (tenant_id, user_id, role) values ($1, $2, 'paralegal')",
      [alderbrook, dana.userId],
    );
    await rejectsWithIdentityCode(
      resetTwoFactor(app.db, averyAtHarborview, dana.userId),
      "member_of_other_tenant",
    );

    await deliverNotices(); // enrolment's own notice, so only the reset's follow
    const before = mailer.sent.length;
    const result = await operatorResetTwoFactor(migratorDb, dana.email);
    assert.deepEqual(result.departments, [
      fixtureTenants.alderbrook.name,
      fixtureTenants.harborview.name,
    ]);
    assert.equal(
      await verifySession(deps, browser.headers()),
      null,
      "sessions ended",
    );
    const state = await migrator.query<{ enabled: boolean; factors: number }>(
      `select person.two_factor_enabled as enabled,
              (select count(*)::int from identity.two_factors where user_id = person.id) as factors
       from identity.users as person where person.id = $1`,
      [dana.userId],
    );
    assert.deepEqual(state.rows[0], { enabled: false, factors: 0 });
    const again = await signInWithPassword(deps, {
      email: dana.email,
      password,
      headers: new Browser().headers(),
    });
    assert.equal(again.outcome.kind, "setup_required");

    const events = await migrator.query<{
      tenant_id: string | null;
      actor_user_id: string | null;
    }>(
      `select tenant_id, actor_user_id from identity.security_events
       where event_type = 'two_factor_reset' and subject_user_id = $1
       order by tenant_id nulls first`,
      [dana.userId],
    );
    // Fixture IDs order Harborview (…0001) before Alderbrook (…0002).
    assert.deepEqual(
      events.rows,
      [
        { tenant_id: null, actor_user_id: null },
        { tenant_id: harborview, actor_user_id: null },
        { tenant_id: alderbrook, actor_user_id: null },
      ],
      "one account-level event and one per department, with no actor",
    );

    await deliverNotices();
    const sent = mailer.sent.slice(before);
    const toDana = sent.filter((message) => message.to === dana.email);
    assert.equal(toDana.length, 1, "the person is told exactly once");
    assert.equal(toDana[0]?.subject, "Your two-step verification was reset");
    assert.match(
      toDana[0]?.text ?? "",
      /A Legal Workspaces operator reset two-step verification on your Legal Workspaces account/,
    );
    for (const administrator of [avery, morgan]) {
      const notices = sent.filter(
        (message) =>
          message.to === administrator.email &&
          message.subject === "Two-step verification was reset for a member",
      );
      assert.equal(
        notices.length,
        1,
        `${administrator.displayName} is told once`,
      );
      assert.match(
        notices[0]?.text ?? "",
        /A Legal Workspaces operator reset two-step verification for Dana Whitlock/,
      );
    }
  });

  test("an operator reset needs a known account with two-step verification on", async () => {
    const eventsFor = async (userId: string) =>
      (
        await migrator.query(
          "select 1 from identity.security_events where subject_user_id = $1 and event_type = 'two_factor_reset'",
          [userId],
        )
      ).rowCount;
    await assert.rejects(
      operatorResetTwoFactor(migratorDb, "nobody.here@harborview.example.test"),
      OperatorResetError,
    );
    const caseyEvents = await eventsFor(casey.id);
    await assert.rejects(
      operatorResetTwoFactor(migratorDb, casey.email),
      /nothing to reset/,
      "Casey has never turned on two-step verification",
    );
    assert.equal(await eventsFor(casey.id), caseyEvents, "nothing recorded");
  });

  test("revoking a member ends their sessions; they are not emailed", async () => {
    const browser = await signInFully(member);
    const before = mailer.sent.length;
    await revokeMembership(app.db, averyAtHarborview, member.userId);
    assert.equal(await verifySession(deps, browser.headers()), null);
    await deliverNotices();
    assert.ok(
      mailer.sent.slice(before).every((message) => message.to !== member.email),
      "the person whose access ended is not emailed",
    );
    const tenantsLeft = await identityRole.query(
      "select * from identity.active_tenants_for_user($1)",
      [member.userId],
    );
    assert.equal(tenantsLeft.rowCount, 0);
    await rejectsWithIdentityCode(
      revokeMembership(app.db, averyAtHarborview, avery.id),
      "invalid_target",
    );
    await rejectsWithIdentityCode(
      revokeMembership(
        app.db,
        { userId: casey.id, tenantId: harborview },
        avery.id,
      ),
      "not_authorized",
    );
  });
});

// ---------------------------------------------------------------------------
// Passwords
// ---------------------------------------------------------------------------

describe("passwords", () => {
  let member: Member;

  before(async () => {
    member = await enrolMember(
      "noor.haddad@harborview.example.test",
      "Noor Haddad",
    );
  });

  test("a reset request gets the same answer whether or not the address has an account", async () => {
    const before = mailer.sent.length;
    const unknown = await requestPasswordReset(deps, {
      email: "nobody.here@harborview.example.test",
      headers: new Browser().headers(),
    });
    assert.equal(unknown.outcome.kind, "sent_if_known");
    assert.equal(
      mailer.sent.length,
      before,
      "nothing is sent for an unknown address",
    );
    const known = await requestPasswordReset(deps, {
      email: member.email,
      headers: new Browser().headers(),
    });
    assert.deepEqual(known.outcome, unknown.outcome);
    assert.equal(
      lastEmailTo(member.email).subject,
      "Reset your Legal Workspaces password",
    );
  });

  test("a reset link works once, ends every session and tells the person", async () => {
    const browser = await signInFully(member);
    const token = linkToken(lastEmailTo(member.email).text, "/reset-password");
    const short = await resetPassword(deps, {
      token,
      newPassword: "too short",
      headers: new Browser().headers(),
    });
    assert.equal(short.outcome.kind, "invalid_password");
    const newPassword = "a different long passphrase";
    const reset = await resetPassword(deps, {
      token,
      newPassword,
      headers: new Browser().headers(),
    });
    assert.equal(reset.outcome.kind, "reset");
    const replay = await resetPassword(deps, {
      token,
      newPassword: "yet another long passphrase",
      headers: new Browser().headers(),
    });
    assert.equal(replay.outcome.kind, "invalid_link");
    assert.equal(
      await verifySession(deps, browser.headers()),
      null,
      "sessions ended",
    );
    const oldPassword = await signInWithPassword(deps, {
      email: member.email,
      password,
      headers: new Browser().headers(),
    });
    assert.equal(oldPassword.outcome.kind, "invalid_credentials");
    await signInFully(member, newPassword);
    await deliverNotices();
    assert.equal(
      lastEmailTo(member.email).subject,
      "Your Legal Workspaces password was changed",
    );
    // Restore the shared password for later tests.
    const restore = await signInFully(member, newPassword);
    const restored = await changePassword(deps, {
      currentPassword: newPassword,
      newPassword: password,
      userId: member.userId,
      headers: restore.headers(),
    });
    assert.equal(restored.outcome.kind, "changed");
  });

  test("an expired reset link does not work, and requests are limited per account", async () => {
    await requestPasswordReset(deps, {
      email: member.email,
      headers: new Browser().headers(),
    });
    const token = linkToken(lastEmailTo(member.email).text, "/reset-password");
    await migrator.query(
      "update identity.verifications set expires_at = now() - interval '1 second' where identifier = $1",
      [`reset-password:${token}`],
    );
    const expired = await resetPassword(deps, {
      token,
      newPassword: "an expired link passphrase",
      headers: new Browser().headers(),
    });
    assert.equal(expired.outcome.kind, "invalid_link");

    await migrator.query("delete from identity.rate_limits");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await requestPasswordReset(deps, {
        email: member.email,
        headers: new Browser().headers(),
      });
    }
    const before = mailer.sent.length;
    const limited = await requestPasswordReset(deps, {
      email: member.email,
      headers: new Browser().headers(),
    });
    assert.equal(
      limited.outcome.kind,
      "sent_if_known",
      "the answer does not change",
    );
    assert.equal(mailer.sent.length, before, "but nothing more is sent");
  });

  test("changing a password needs the current one and signs out other sessions", async () => {
    const laptop = await signInFully(member);
    const phone = await signInFully(member);
    const wrong = await changePassword(deps, {
      currentPassword: "not the password at all",
      newPassword: "a brand new passphrase",
      userId: member.userId,
      headers: laptop.headers(),
    });
    assert.equal(wrong.outcome.kind, "wrong_password");
    const changed = await changePassword(deps, {
      currentPassword: password,
      newPassword: "a brand new passphrase",
      userId: member.userId,
      headers: laptop.headers(),
    });
    assert.equal(changed.outcome.kind, "changed");
    laptop.apply(changed.headers);
    assert.ok(
      await verifySession(deps, laptop.headers()),
      "this session continues",
    );
    assert.equal(
      await verifySession(deps, phone.headers()),
      null,
      "other sessions end",
    );
    await deliverNotices();
    assert.equal(
      lastEmailTo(member.email).subject,
      "Your Legal Workspaces password was changed",
    );
  });
});

// ---------------------------------------------------------------------------
// The department's first Legal Administrator and handover
// ---------------------------------------------------------------------------

describe("bootstrap and administrator handover", () => {
  const kestrel = "kestrel-legal";

  before(async () => {
    await migrator.query(
      "insert into app.tenants (slug, name) values ($1, 'Kestrel Logistics — Legal Department'), ('wren-legal', 'Wren Analytics — Legal Department')",
      [kestrel],
    );
  });

  test("an attorney who manages a one-attorney department hands over when a Legal Administrator joins", async () => {
    await createBootstrapInvitation(
      migratorDb,
      {
        tenantSlug: kestrel,
        email: "rowan.ellery@kestrel.example.test",
        displayName: "Rowan Ellery",
        alsoAttorney: true,
      },
      { mailer, baseUrl },
    );
    const rowanToken = linkToken(
      lastEmailTo("rowan.ellery@kestrel.example.test").text,
      "/invitation",
    );
    const rowan = await acceptInvitationWithNewAccount(identity.db, {
      token: rowanToken,
      displayName: "Rowan Ellery",
      password,
    });
    const tenant = await migrator.query<{ id: string }>(
      "select id from app.tenants where slug = $1",
      [kestrel],
    );
    const kestrelId = tenant.rows[0]?.id ?? "";
    const rolesOf = async (userId: string) =>
      (
        await migrator.query<{ role: string }>(
          "select role from app.membership_roles where tenant_id = $1 and user_id = $2 order by role",
          [kestrelId, userId],
        )
      ).rows.map((row) => row.role);
    assert.deepEqual(await rolesOf(rowan.userId), [
      "attorney",
      "legal_administrator",
    ]);

    await assert.rejects(
      createBootstrapInvitation(
        migratorDb,
        {
          tenantSlug: kestrel,
          email: "someone.new@kestrel.example.test",
          displayName: "Someone New",
          alsoAttorney: true,
        },
        { mailer, baseUrl },
      ),
      BootstrapError,
    );

    await createInvitation(
      app.db,
      { userId: rowan.userId, tenantId: kestrelId },
      {
        email: "lee.marsh@kestrel.example.test",
        displayName: "Lee Marsh",
        roles: ["legal_administrator"],
      },
      { mailer, baseUrl },
    );
    const leeToken = linkToken(
      lastEmailTo("lee.marsh@kestrel.example.test").text,
      "/invitation",
    );
    const lee = await acceptInvitationWithNewAccount(identity.db, {
      token: leeToken,
      displayName: "Lee Marsh",
      password,
    });
    assert.deepEqual(
      await rolesOf(rowan.userId),
      ["attorney"],
      "the attorney keeps Attorney only",
    );
    assert.deepEqual(await rolesOf(lee.userId), ["legal_administrator"]);
    const handover = await migrator.query(
      "select 1 from identity.security_events where event_type = 'administrator_handover' and subject_user_id = $1",
      [rowan.userId],
    );
    assert.equal(handover.rowCount, 1);
    await deliverNotices();
    const notice = lastEmailTo("rowan.ellery@kestrel.example.test");
    assert.equal(
      notice.subject,
      "Legal Workspaces has a new Legal Administrator",
    );
    assert.match(notice.text, /Lee Marsh joined/);
    assert.match(notice.text, /You keep your Attorney role/);
  });

  test("a combined first invitation fails if the department gained a member before acceptance", async () => {
    await createBootstrapInvitation(
      migratorDb,
      {
        tenantSlug: "wren-legal",
        email: "ash.porter@wren.example.test",
        displayName: "Ash Porter",
        alsoAttorney: true,
      },
      { mailer, baseUrl },
    );
    const token = linkToken(
      lastEmailTo("ash.porter@wren.example.test").text,
      "/invitation",
    );
    await migrator.query(
      `insert into app.tenant_memberships (tenant_id, user_id, status)
       select id, $1, 'active' from app.tenants where slug = 'wren-legal'`,
      [morgan.id],
    );
    await rejectsWithIdentityCode(
      acceptInvitationWithNewAccount(identity.db, {
        token,
        displayName: "Ash Porter",
        password,
      }),
      "attorney_administrator_combination",
    );
  });

  test("an operator cannot combine Attorney with Legal Administrator in a department that has members", async () => {
    await assert.rejects(
      createBootstrapInvitation(
        migratorDb,
        {
          tenantSlug: fixtureTenants.harborview.slug,
          email: "first.manager@harborview.example.test",
          displayName: "First Manager",
          alsoAttorney: true,
        },
        { mailer, baseUrl },
      ),
      BootstrapError,
    );
  });
});

// ---------------------------------------------------------------------------
// Least privilege
// ---------------------------------------------------------------------------

describe("least privilege", () => {
  test("the application role cannot read sign-in secrets or the notice queue", async () => {
    for (const table of [
      "sessions",
      "accounts",
      "verifications",
      "two_factors",
      "rate_limits",
      "used_authenticator_codes",
      "notifications",
    ]) {
      await rejectsWithState(
        appRole.query(`select 1 from identity.${table} limit 1`),
        "42501",
      );
    }
  });

  test("the identity role cannot administer, write events or queue notices", async () => {
    await rejectsWithState(
      identityRole.query("select app.revoke_membership($1)", [casey.id]),
      "42501",
    );
    await rejectsWithState(
      identityRole.query("select app.reset_two_factor($1)", [casey.id]),
      "42501",
    );
    await rejectsWithState(
      identityRole.query(
        "insert into identity.security_events (event_type) values ('sign_in')",
      ),
      "42501",
    );
    await rejectsWithState(
      identityRole.query(
        "insert into identity.notifications (event_id, recipient_user_id, kind) values (1, $1, 'member_joined')",
        [avery.id],
      ),
      "42501",
    );
    await rejectsWithState(
      identityRole.query(
        "update identity.users set email = email where id = $1",
        [avery.id],
      ),
      "42501",
    );
    await rejectsWithState(
      identityRole.query(
        "delete from identity.two_factors where user_id = $1",
        [avery.id],
      ),
      "42501",
    );
  });

  test("access activity is visible to the department's Legal Administrators only", async () => {
    const administrator = await loadPeopleOverview(app.db, averyAtHarborview);
    assert.ok(administrator.activity.length > 0);
    assert.ok(
      administrator.members.some((person) => person.email === avery.email),
    );
    const attorney = await loadPeopleOverview(app.db, {
      userId: casey.id,
      tenantId: harborview,
    });
    assert.equal(attorney.activity.length, 0);
  });
});

// ---------------------------------------------------------------------------
// Code and database agree
// ---------------------------------------------------------------------------

describe("code lists match the database checks", () => {
  async function checkValues(constraint: string): Promise<string[]> {
    const result = await migrator.query<{ definition: string }>(
      "select pg_get_constraintdef(oid) as definition from pg_constraint where conname = $1",
      [constraint],
    );
    const definition = result.rows[0]?.definition ?? "";
    return [...definition.matchAll(/'([a-z_]+)'/g)]
      .map((match) => match[1] ?? "")
      .sort();
  }

  test("roles, event types and notice kinds", async () => {
    assert.deepEqual(
      await checkValues("membership_roles_role_check"),
      [...legalRoles].sort(),
    );
    assert.deepEqual(
      await checkValues("security_events_type_check"),
      [...securityEventTypes].sort(),
    );
    assert.deepEqual(
      await checkValues("notifications_kind_check"),
      [...notificationKinds].sort(),
    );
  });
});
