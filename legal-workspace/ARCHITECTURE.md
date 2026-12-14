# Architecture

## Implemented foundation

Next.js App Router, React, strict TypeScript, Tailwind CSS, ESLint and npm lockfile. app/layout.tsx owns metadata and global styling; app/page.tsx is a static public foundation page. System fonts avoid a build-time Google Fonts dependency. Local server binds to 127.0.0.1:3000. Node 24 is the target (.nvmrc); a workspace-local runtime lives in ../.local/node24. Global Node is unchanged.

## Planned boundaries (not implemented)

Keep future UI components reusable and service/domain logic separate from UI. Use Next.js server capabilities and route handlers with modular services. PostgreSQL with Drizzle ORM/Kit and node-postgres is selected for development in [ADR-001](docs/decisions/001-postgresql-orm.md). Self-hosted Better Auth with independent invite-based email/password and authenticator MFA is selected in [ADR-002](docs/decisions/002-identity.md), after comparison with WorkOS/Auth0. The tenant data boundary is implemented by LW-003 and sign-in by LW-004 ([ADR-003](docs/decisions/003-identity-mapping-and-sign-in.md)); see the sections below. No external identity service was purchased or account created. Add shadcn/ui, Lucide and TanStack Table when actual UI tickets need them.

Before storing any matters, implement tenant scoping at every data boundary, server-side authorization, matter permissions and ethical walls. Design retention, legal holds, encryption, audit history, residency and AI processing controls explicitly. Do not log confidential narratives or expose secrets to clients. SOC 2 readiness is a design goal, not a certification or implemented control.

Microsoft, Google and other providers must be optional adapters; provider failure must not block core matter access. No integrations are required for local startup. PWA and login startup are future work subject to platform support and user configuration.

Validated on Node 24.24.0. Explicit turbopack.root confines framework resolution to this app rather than unrelated parent lockfiles. See DEVELOPMENT_STATUS.md for actual checks and limitations.

## Replacement roadmap R1

The user-authorized replacement blueprint and backlog in docs/ now govern implementation. The existing stack is unchanged by this planning update. LW-001 establishes one canonical local Git project and repeatable quality checks; LW-002 evaluates current ORM/auth choices and records the threat model; LW-003–006 establish persistence, independent authentication, authorization and safe audit history before protected workflows. LW-002 now selects the development approach in the decision records; implementation and runtime verification are still separate tickets.

The browser/PWA, spreadsheet views, reports and eventual Outlook add-in must share the same server-side services and authorization rules. Three data layers remain distinct: original attorney text and version history, structured facts linked to sources, and approved reporting. Optional adapters may propose links/updates; consequential changes require authorized review. The full provider catalog is planned scope and requires capability/licensing checks during the relevant ticket.

LW-027 voice commands depend on LW-026 proposal controls. Treat transcription and command interpretation as input adapters producing a reviewable proposal; do not let a transcription callback write directly to matter, task or calendar storage. Reuse typed-edit services with authorization, validation, version checks and audit attribution at commit. Store any retained transcript as protected source material, exclude it from diagnostics, and retain no raw audio by default. No voice provider or browser API is selected in this planning amendment.

The Contracts area (LW-036–041) is another area of the same application over shared tenant, authorization, document and audit services. E-signature providers, inbound and outbound mail, and migration connectors are optional adapters behind interfaces; built-in signing and CSV import work with none configured. Business contract viewers, contract requesters and external signers are new principals that receive minimal projections, never full matter or contract objects.

## LW-001 implemented quality baseline

The canonical Git root is the parent legal-matter-workspace directory; this app stays in legal-workspace/ so development paths remain stable. Original history/origin are retained, and original-repository/README.md preserves the original source. Runtime, build outputs, generated types and private env files are ignored, with .env.example explicitly included.

Shared Prettier configuration lives at the Git root. App npm scripts expose format, format:check, test and check. The Node built-in test harness starts the production artifact on an OS-assigned loopback port, checks the home page, linked CSS/JavaScript and a missing route, then shuts down its own child. It is an HTTP smoke test, not browser rendering or functional security testing. Unit tests in tests/unit (npm run test:unit, part of check) cover code that needs no database or server. For example, they render the logo and read the colour tokens from app/globals.css to check its contrast in both themes. The root .github/workflows/ci.yml prepares Node 24, lockfile install and the same check sequence, with read-only repository permissions and no deployment steps. It runs on every push and pull request.

## LW-002 decisions and authorization boundaries

Read [ADR-001](docs/decisions/001-postgresql-orm.md), [ADR-002](docs/decisions/002-identity.md), the [access policy](docs/security/access-policy.md) and [threat model](docs/security/threat-model.md) before persistence or identity implementation. The selected local database baseline is the separately provisioned installed PostgreSQL 16 major; patch/driver compatibility and isolation are tested in LW-003. No existing cluster is to be reused or reset implicitly.

User-confirmed roles include attorneys, paralegals, legal administrative staff, Legal Administrator and leadership. Legal Administrator defaults to all tenant matters except explicit attorney exclusions. Paralegals default to matters assigned with an attorney; broad grants require explicit authorization, and billing needs its own assignment. Legal Administrator retains standing billing/invoice and counsel-handoff access even on a restricted matter through a dedicated minimal projection, not a full matter response. Matters, invoices and handoffs retain a responsible in-house attorney. This explicit exception supersedes the original blanket prohibition on default administrative content access.

Identity storage, membership bootstrap and tenant-domain transactions need distinct data boundaries. Never make the authentication adapter a reason to disable all tenant isolation. Optional social/SSO methods remain disabled until their identity mapping, assurance/MFA and revocation gates pass. Authentication is not matter authorization.

## LW-003 tenant data boundary (implemented)

PostgreSQL 16 with Drizzle ORM 0.45, Drizzle Kit 0.31 and node-postgres. Local development uses a dedicated loopback-only cluster in ../.local/postgres16; CI uses a disposable PostgreSQL 16 service container. Procedures are in README.md; tested guarantees and limitations are in DEVELOPMENT_STATUS.md.

| Path                                          | Responsibility                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| lib/db/schema.ts                              | Typed tables: identity.users, app.tenants, app.tenant_memberships, app.business_units                  |
| db/migrations/0000_tenant_identity_foundation | Generated, reviewed DDL: keys, constraints, indexes                                                    |
| db/migrations/0001_tenant_context_and_rls     | Reviewed SQL: context functions, grants, forced row-level security                                     |
| lib/db/tenant-context.ts                      | withTenantContext: transaction-local context verified against an active membership                     |
| lib/db/pool.ts, lib/db/server.ts              | Runtime pool factory; server-only entry point that accepts lw_app credentials only                     |
| scripts/db/                                   | Cluster lifecycle, provisioning, migrate, seed and guarded reset (loopback and project databases only) |
| tests/db/tenant-isolation.test.ts             | Real-database isolation tests run as the actual restricted roles                                       |

Roles: lw_migrator owns objects and runs migrations/seed; lw_app is the only runtime domain role (not superuser, owner or BYPASSRLS; CONNECT only); lw_identity serves sign-in and membership bootstrap and has no tenant-domain grants. The cluster administrator is used only for provisioning and reset.

Request flow: a verified server session (LW-004) or a recorded job actor supplies the user ID; the requested tenant is checked by PostgreSQL inside the same transaction; policies compare each row's tenant_id with app.current_tenant_id(), which is NULL unless that user's membership in that tenant is active. Context settings are transaction-local, so pooled connections never carry a previous tenant. Tenant isolation is not matter authorization; LW-005 layers role, assignment, grant and exclusion rules on top.

Every new tenant-domain table must:

1. Carry tenant_id NOT NULL referencing app.tenants, with a (tenant_id, id) key.
2. Reference other tenant rows through composite (tenant_id, …) foreign keys so cross-tenant links are impossible.
3. Scope uniqueness to the tenant: unique (tenant_id, …), never a global unique on tenant data.
4. In a reviewed custom migration, enable and force row-level security, grant lw_app only the privileges it needs, and add a policy using tenant_id = (SELECT app.current_tenant_id()) for both USING and WITH CHECK.
5. Be accessed only through withTenantContext, and gain isolation tests for cross-tenant read, write and reassignment.

Published migrations are append-only. Never use drizzle-kit push. CI fails if lib/db/schema.ts changes without a committed migration.

## LW-004 sign-in boundary (implemented)

Self-hosted Better Auth 1.7.30 with invitations, passwords and authenticator-app two-step verification. Decisions and tradeoffs are in [ADR-003](docs/decisions/003-identity-mapping-and-sign-in.md); the operator runbook is in README.md "Local sign-in"; end-user instructions are in the [user guide](docs/user-guide/README.md).

| Path                                        | Responsibility                                                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| lib/auth/create-auth.ts                     | Better Auth instance: explicit table map onto identity.\*, signup off, session and two-factor policy, redacted logger               |
| lib/auth/config.ts, lib/auth/policy.ts      | Environment parsing that fails closed in production; every limit, lifetime and threshold in one place                               |
| lib/auth/flows.ts                           | Sign-in, code, setup, password and recovery-code flows: abuse limits, one-time codes and the security events they record            |
| lib/auth/server.ts                          | Server-only service wiring (lw_identity and lw_app connections, mailer) and after-response notice sending                           |
| lib/auth/session.ts                         | Verified session, idle limit, workspace resolution and guards: requireSignedIn, requireVerified, requireWorkspace                   |
| lib/identity/                               | Invitations, administration, notices, bootstrap and operator reset; typed errors for the database's custom SQLSTATEs                |
| db/migrations/0002–0004                     | Better Auth tables, rate limits, events and notices; forced RLS, least-privilege grants, SECURITY DEFINER functions, notice trigger |
| app/sign-in, app/invitation, app/account, … | Server actions and screens; no business rules in components                                                                         |
| components/ui                               | Accessible buttons, fields, alerts, confirm step, DayLog and page shells on semantic theme tokens; see docs/design/foundation.md    |
| scripts/auth/                               | Operator tools (bootstrap invitation, two-step reset); local databases only                                                         |
| tests/db/sign-in.test.ts                    | Real-database tests of every flow, limit and privilege rule                                                                         |

Request flow: a server action or page calls a guard in lib/auth/session.ts. The guard verifies the session with Better Auth (cookies, expiry, the idle limit and two-step status), resolves the department from the person's active memberships and opens withTenantContext with the verified user ID. Better Auth's HTTP handler is not mounted.

Rules for new code:

1. Every protected page and server action starts with requireVerified() or requireWorkspace() (requireLegalAdministrator() for administration). Middleware and client checks are never the control.
2. Take the user ID only from the verified session, never from input. A department ID from input or a cookie is a request that the database must confirm.
3. Account and access changes go through the identity functions so they are audited and notified. Never write identity.security_events or identity.notifications directly from the application.
4. Build Better Auth request headers with requestHeaders(), never the raw headers() value.
5. Nothing derived from a token, code, secret or session goes to logs, errors, URLs other than the emailed link, or the client beyond the screen that shows it once.
