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
import pg from "pg";
import type { AuthConfig } from "../../lib/auth/config";
import { createAuth } from "../../lib/auth/create-auth";
import {
  beginTwoFactorSetup,
  finishTwoFactorSetup,
  signInWithPassword,
  signOut,
  verifySession,
  verifySignInCode,
  type FlowDependencies,
} from "../../lib/auth/flows";
import { MemoryMailer } from "../../lib/auth/mailer";
import { fixtureTenants, fixtureUsers } from "../../lib/db/fixtures";
import { createIdentityDatabase, createRuntimeDatabase } from "../../lib/db/pool";
import { toIdentityError } from "../../lib/identity/errors";
import {
  acceptInvitationWithNewAccount,
  createInvitation,
  describeInvitation,
} from "../../lib/identity/invitations";
import { dispatchNotifications } from "../../lib/identity/notifications";
import { hashToken } from "../../lib/identity/tokens";
import { DATABASE_NAMES, connectionConfig } from "../../scripts/db/config";

const database = DATABASE_NAMES.test;
const harborview = fixtureTenants.harborview.id;
const { avery, casey } = fixtureUsers;
const baseUrl = "http://127.0.0.1:3000";

const identity = createIdentityDatabase({
  ...connectionConfig("identity", database),
  max: 2,
});
const app = createRuntimeDatabase({ ...connectionConfig("app", database), max: 2 });
const migrator = new pg.Pool({ ...connectionConfig("migrator", database), max: 1 });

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
  const valid = new Set([-30_000, 0, 30_000].map((shift) => totp(uri, Date.now() + shift)));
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
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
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
async function enrolMember(email: string, displayName: string): Promise<Member> {
  await createInvitation(
    app.db,
    { userId: avery.id, tenantId: harborview },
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
  const signIn = await signInWithPassword(deps, { email, password, headers: browser.headers() });
  assert.equal(signIn.outcome.kind, "setup_required");
  browser.apply(signIn.headers);
  const started = await beginTwoFactorSetup(deps, { password, headers: browser.headers() });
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

/** Password then authenticator code; returns the signed-in browser. */
async function signInFully(member: Member): Promise<Browser> {
  const browser = new Browser();
  const first = await signInWithPassword(deps, {
    email: member.email,
    password,
    headers: browser.headers(),
  });
  assert.equal(first.outcome.kind, "code_required");
  browser.apply(first.headers);
  const second = await verifySignInCode(deps, {
    code: totp(member.totpUri),
    codeKind: "authenticator",
    headers: browser.headers(),
  });
  assert.equal(second.outcome.kind, "signed_in");
  browser.apply(second.headers);
  return browser;
}

before(async () => {
  await migrator.query("select 1");
});

beforeEach(async () => {
  // Abuse counters are per client; tests share the "local" client.
  await migrator.query("delete from identity.rate_limits");
});

after(async () => {
  await Promise.all([identity.pool.end(), app.pool.end(), migrator.end()]);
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
      { email, displayName: "Riley Okafor", roles: ["paralegal", "leadership"] },
      { mailer, baseUrl },
    );
    assert.equal(created.emailSent, true);
    const message = lastEmailTo(email);
    assert.equal(message.subject, "You're invited to Legal Workspace");
    assert.match(message.text, /as Paralegal and Leadership/);
    assert.match(message.text, /expires on .+ UTC/);
    const token = linkToken(message.text, "/invitation");

    const stored = await migrator.query<{ token_hash: string; roles: string[] }>(
      "select token_hash, roles from app.invitations where id = $1",
      [created.invitationId],
    );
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
    assert.equal((await describeInvitation(identity.db, token)).status, "accepted");

    const result = await dispatchNotifications(identity.db, mailer);
    assert.ok(result.sent >= 1);
    const notice = lastEmailTo(avery.email);
    assert.equal(notice.subject, "A new member joined Legal Workspace");
    assert.match(notice.text, /Riley Okafor accepted their invitation/);
    assert.match(notice.text, /as Paralegal and Leadership/);
    assert.doesNotMatch(notice.text, /https?:\/\//);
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

    const signedIn = await signInWithPassword(deps, { email, password, headers: browser.headers() });
    assert.equal(signedIn.outcome.kind, "setup_required");
    browser.apply(signedIn.headers);
    const session = await verifySession(deps, browser.headers());
    assert.equal(session?.twoFactorEnabled, false);

    const refused = await beginTwoFactorSetup(deps, {
      password: "not the password at all",
      headers: browser.headers(),
    });
    assert.equal(refused.outcome.kind, "wrong_password");
    const started = await beginTwoFactorSetup(deps, { password, headers: browser.headers() });
    if (started.outcome.kind !== "started") assert.fail(started.outcome.kind);
    browser.apply(started.headers);
    assert.equal(started.outcome.recoveryCodes.length, 10);
    assert.match(started.outcome.totpUri, /^otpauth:\/\/totp\/Legal%20Workspace:/);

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
    assert.notEqual(upgraded?.sessionId, session?.sessionId, "the session was replaced");

    member = {
      email,
      userId: upgraded?.userId ?? "",
      totpUri: started.outcome.totpUri,
      recoveryCodes: started.outcome.recoveryCodes,
    };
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

  test("enrolMember helper completes the full path", async () => {
    const other = await enrolMember("sam.whitfield@harborview.example.test", "Sam Whitfield");
    assert.equal((await verifySession(deps, (await signInFully(other)).headers()))?.userId, other.userId);
  });
});
