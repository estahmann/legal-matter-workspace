# ADR-003: identity mapping and sign-in implementation

Status: accepted and implemented, December 12, 2026. Ticket: LW-004. Builds on [ADR-002](002-identity.md), which selected self-hosted Better Auth, and on the [access policy](../security/access-policy.md), which records the user's decisions on sessions, two-step verification resets and notices. Evidence is in DEVELOPMENT_STATUS.md.

## Context

LW-004 needed independent sign-in, invitations, authenticator-app two-step verification with recovery, and session revocation, all feeding the LW-003 tenant boundary without weakening it. The library documentation service (Context7) was unavailable during implementation, so every Better Auth option used below was checked against the installed package's source and type definitions, and behaviour was confirmed by tests against the real database rather than taken from examples.

Pinned versions: better-auth 1.7.30 (exact) and uqr 0.1.3 for QR codes, on Next.js 16.5.1, React 19.3.1, Drizzle ORM 0.45.4 and PostgreSQL 16.

## Decisions

### 1. One global identity; memberships stay ours

Better Auth's user is identity.users, mapped explicitly table by table (user, session, account, verification, two_factor) with no pluralization rules. Its `name` field maps to display_name, and IDs are database UUIDs. Email addresses are unique without regard to case. A person has one identity and one password and authenticator across every department they belong to; department membership and roles stay in app.tenant_memberships and app.membership_roles, owned by the application. Better Auth's organization plugin is not used, because its organizations would duplicate tenants and could not express ethical walls.

Self-signup is disabled. An account is created only by identity.accept_invitation_new_account(), so nobody can create an account without a valid invitation, and accounts are never linked by matching email addresses.

### 2. The verified session supplies the user; the database checks the department

Server code gets the user ID only from a session Better Auth has verified (lib/auth/session.ts) and passes it to withTenantContext. The department comes from the lw_tenant cookie, which is only a preference: every request re-checks it against the person's active memberships through identity.active_tenants_for_user(), and PostgreSQL re-checks it again inside the transaction. Signing out deletes the preference, so a shared computer doesn't reveal which department was used.

### 3. No mounted auth HTTP handler

Better Auth's handler is not mounted; there is no /api/auth surface. Every flow is a Next.js server action calling auth.api.* on the server (lib/auth/flows.ts). Next.js rejects server action requests whose Origin doesn't match the host, Better Auth's trusted origins are set to the one base URL, and the abuse limits below are ours, because Better Auth's limiter covers only its handler.

Tradeoff: some Better Auth features that assume the handler (client SDK, social callbacks) need explicit work if they are ever enabled. That is deliberate; see section 11.

### 4. Session limits

- **8 hours absolute.** Better Auth sessions expire 8 hours after sign-in and are never extended.
- **30 minutes idle.** lib/auth/session.ts reads sessions.last_active_at on every request, deletes a session idle for 30 minutes, and records activity at most once a minute. A sliding cookie couldn't be used, because a cookie can't be renewed while a Server Component renders.
- Better Auth's cookie cache is off, so a revoked session ends on the next request. Password changes and resets, two-step verification resets, enabling two-step verification and removing someone's last membership all delete sessions.

### 5. Two-step verification

- TOTP with Better Auth's two-factor plugin. Ten recovery codes are stored encrypted and each works once. After 10 wrong codes, two-step verification locks for 15 minutes, even for a correct code.
- **Turning it on ends password-only sessions.** Any session created before enrolment is deleted, except the current one, which Better Auth replaces.
- **One-time authenticator codes.** Better Auth accepts the previous, current and next 30-second code and doesn't track use. identity.used_authenticator_codes records a SHA-256 digest of each accepted user and code for 3 minutes, so a code works once (NIST SP 800-63B 5.1.4.2, RFC 6238 5.2). Better Auth has already issued a session and consumed the sign-in challenge before this check runs. So a replayed code ends that session through Better Auth's own sign-out, which expires the cookie, and the person is told to start again. Reporting "wrong code" instead would leave them retrying against a challenge that no longer exists.
- The QR code is drawn on the server as an SVG path (uqr), so the secret never goes to a third-party image service. The manual key is shown in groups of four.
- Without JavaScript, signing in, using a recovery code, resetting a password and accepting an invitation all work, because the recovery-code choice is a URL parameter, not client state. **Known limitation:** setting up two-step verification needs JavaScript, because its three steps keep the begin step's state in the browser. Without it, the confirming code still turns two-step verification on, but the recovery codes aren't shown, and the guide tells people to get new ones. A server-held setup state would remove this limitation, at the cost of storing the pending secret outside Better Auth.

### 6. Abuse limits

Fixed-window counters in identity.rate_limits, checked before any password or code is verified:

| Limit                               | Window     | Maximum |
| ----------------------------------- | ---------- | ------- |
| Password attempts per account       | 15 minutes | 10      |
| Password attempts per client        | 1 minute   | 30      |
| Code attempts per client            | 1 minute   | 20      |
| Password-reset requests per account | 1 hour     | 3       |
| Password-reset requests per client  | 1 hour     | 30      |
| Invitation acceptances per client   | 1 hour     | 30      |

"Client" is the address from LW_TRUSTED_CLIENT_IP_HEADER, which production requires; locally every request is one client. A wrong password and an unknown address get the same answer, and a password-reset request gets the same answer and response time whether or not the address has an account (the email is sent in the background).

### 7. Invitations and administration in the database

Invitation tokens are 256-bit random values. Only a SHA-256 digest is stored, the token travels only in the emailed link, and an invitation is single-use, email-bound and expires after 7 days. Accepting, inviting, withdrawing, removing access and resetting two-step verification are SECURITY DEFINER functions (migration 0003). They take the actor and department from the database-verified context, never from parameters, and they enforce the access policy's rules: no self-changes; a Legal Administrator resets only people whose memberships are all in their department; Legal Administrator and Attorney are never combined, except in an operator's first invitation into an empty department, with automatic handover later. Errors carry custom SQLSTATEs mapped to typed errors.

The **operator reset** (migration 0004, scripts/auth/reset-two-step.ts) is the documented procedure for people no Legal Administrator may reset. Like the bootstrap invitation, it runs as lw_migrator after the operator has confirmed the person's identity out of band. It records an account-level event, which is the audit record and tells the person once, and one event per active department, which tells that department's Legal Administrators. lw_migrator could already change these tables, so the tool adds no capability; it replaces ad-hoc SQL with an audited, notifying path. Deployed operator tooling is LW-023's.

### 8. Notices through an outbox

A trigger on identity.security_events queues each notice in identity.notifications in the same transaction as the change. A notice can be delayed by a crash but never lost, and no code path can record an event without its notices. After the response, lw_identity claims a batch with SKIP LOCKED, commits, then sends, so no transaction waits on email. A failed send is retried every 5 minutes, up to 5 attempts; delivery is at least once. A scheduled sender is a follow-up for the first background-job infrastructure. Until then, notices go out with the next action that sends them. Recipients are listed in the access policy.

### 9. Request headers come from cookies()

When a server action changes cookies, Next.js renders the page again in the same request. cookies() then shows the change, but the raw Cookie header from headers() still holds the old values. Passing the raw header to Better Auth after two-step verification was turned on presented the replaced, deleted session and signed the person out. requestHeaders() therefore rebuilds the Cookie header from cookies(). The end-to-end check that found this is recorded in DEVELOPMENT_STATUS.md.

### 10. Secrets, logs and HTTP

- Better Auth's logger receives library messages only, with email addresses and long opaque values redacted; arguments are dropped. Telemetry is off and the server refuses to start if it is enabled.
- Production configuration fails closed (AuthConfigError) without an https base URL, a trusted client-address header and a real mail transport. No transport exists yet, so production sign-in cannot run.
- Every response sends X-Frame-Options DENY, X-Content-Type-Options nosniff and Referrer-Policy strict-origin-when-cross-origin; the invitation and password-reset pages, whose URLs carry tokens, send no-referrer. X-Powered-By is off. A Content-Security-Policy is deferred to LW-021, because Next.js needs a per-request nonce strategy that affects caching and every page.
- Error pages show a generic message only.

### 11. Optional Microsoft and Google sign-in and enterprise SSO (criterion 3)

None of these are enabled, and none are claimed. They will be configured and tested like this before any is enabled:

- **Configuration.** Each provider is a separate, off-by-default server setting per deployment, with credentials only in server-side environment variables or a secret store. Microsoft uses Better Auth's Microsoft provider with a single-tenant or organization-restricted app registration; Google uses its Google provider restricted to the organization's domain. Enterprise SAML and OIDC use Better Auth's SSO plugin, with provider registration limited to operators until LW-020 defines a Legal Administrator workflow. Callbacks require the handler routes from section 3, mounted only for those providers.
- **Linking.** A provider identity links to an existing account only after the person signs in with their password and two-step verification, and confirms. Matching email addresses never link accounts. A provider sign-in never creates a membership; invitations remain the only way in.
- **Assurance.** Better Auth doesn't put social sign-in through its two-factor challenge. Each provider must either prove equivalent multi-factor assurance (for example an amr or acr claim the organization enforces) or be followed by our own authenticator step before any protected page.
- **Tests before enabling:** state, nonce and PKCE handling; issuer, audience, signature, expiry and replay checks; wrong-tenant and unverified-email rejection; account-linking refusal without a signed-in confirmation; the multi-factor gate; deprovisioning (a disabled provider account can't sign in, and its sessions end); and SAML certificate rotation. Local mock identity providers exercise the protocols; real-provider results are recorded separately. Paid provider accounts need the user's approval first.

### 12. Interface foundations

Screens use semantic colour tokens in light and dark themes, with contrast checked against WCAG 2.2 AA (DEVELOPMENT_STATUS.md lists the ratios), visible focus outlines and labelled fields with linked errors. System fonts are used until LW-042 decides on bundled typefaces. Components live in components/ui and hold no business logic.

## Alternatives considered

- **Mount Better Auth's handler and use its client SDK.** This would mean less code, but it adds an anonymous HTTP surface with its own limiter and cookie behaviour to secure and test. Rejected for now.
- **Let Better Auth own memberships (organization plugin).** Rejected: tenants, roles and future ethical walls must stay in the RLS-protected application schema.
- **Ship without one-time authenticator codes.** That would accept a code observed over a shoulder or phished within its 90-second window. Rejected; the guard costs one small table.
- **Rely on Better Auth's sliding session refresh for the idle limit.** It can't renew cookies during Server Component rendering, so idle expiry would be unreliable. Rejected in favour of the database timestamp.

## Consequences

Patching Better Auth, email delivery and abuse limits are our responsibility (ADR-002). Upgrading Better Auth requires rerunning the sign-in database tests and the end-to-end check, because sections 5 and 9 depend on its internal ordering. Production needs LW-023's mail transport and a trusted proxy before sign-in can run.
