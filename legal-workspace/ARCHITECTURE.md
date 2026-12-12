# Architecture

## Implemented foundation

Next.js App Router, React, strict TypeScript, Tailwind CSS, ESLint and npm lockfile. app/layout.tsx owns metadata and global styling; app/page.tsx is a static public foundation page. System fonts avoid a build-time Google Fonts dependency. Local server binds to 127.0.0.1:3000. Node 24 is the target (.nvmrc); a workspace-local runtime lives in ../.local/node24. Global Node is unchanged.

## Planned boundaries (not implemented)

Keep future UI components reusable and service/domain logic separate from UI. Use Next.js server capabilities and route handlers with modular services. PostgreSQL with Drizzle ORM/Kit and node-postgres is selected for development in [ADR-001](docs/decisions/001-postgresql-orm.md). Self-hosted Better Auth with independent invite-based email/password and authenticator MFA is selected in [ADR-002](docs/decisions/002-identity.md), after comparison with WorkOS/Auth0. Drizzle, its driver/tooling and the server-only guard are now installed as an LW-003 work-in-progress checkpoint; no database integration exists yet. Better Auth is not installed, and no external identity service was purchased or account created. Add shadcn/ui, Lucide and TanStack Table when actual UI tickets need them.

Before storing any matters, implement tenant scoping at every data boundary, server-side authorization, matter permissions and ethical walls. Design retention, legal holds, encryption, audit history, residency and AI processing controls explicitly. Do not log confidential narratives or expose secrets to clients. SOC 2 readiness is a design goal, not a certification or implemented control.

Microsoft, Google and other providers must be optional adapters; provider failure must not block core matter access. No integrations are required for local startup. PWA and login startup are future work subject to platform support and user configuration.

Validated on Node 24.24.0. Explicit turbopack.root confines framework resolution to this app rather than unrelated parent lockfiles. See DEVELOPMENT_STATUS.md for actual checks and limitations.

## Replacement roadmap R1

The user-authorized replacement blueprint and backlog in docs/ now govern implementation. The existing stack is unchanged by this planning update. LW-001 establishes one canonical local Git project and repeatable quality checks; LW-002 evaluates current ORM/auth choices and records the threat model; LW-003–006 establish persistence, independent authentication, authorization and safe audit history before protected workflows. LW-002 now selects the development approach in the decision records; implementation and runtime verification are still separate tickets.

The browser/PWA, spreadsheet views, reports and eventual Outlook add-in must share the same server-side services and authorization rules. Three data layers remain distinct: original attorney text and version history, structured facts linked to sources, and approved reporting. Optional adapters may propose links/updates; consequential changes require authorized review. The full provider catalog is planned scope and requires capability/licensing checks during the relevant ticket.

LW-027 voice commands depend on LW-026 proposal controls. Treat transcription and command interpretation as input adapters producing a reviewable proposal; do not let a transcription callback write directly to matter, task or calendar storage. Reuse typed-edit services with authorization, validation, version checks and audit attribution at commit. Store any retained transcript as protected source material, exclude it from diagnostics, and retain no raw audio by default. No voice provider or browser API is selected in this planning amendment.

## LW-001 implemented quality baseline

The canonical Git root is the parent legal-matter-workspace directory; this app stays in legal-workspace/ so development paths remain stable. Original history/origin are retained, and original-repository/README.md preserves the original source. Runtime, build outputs, generated types and private env files are ignored, with .env.example explicitly included.

Shared Prettier configuration lives at the Git root. App npm scripts expose format, format:check, test and check. The Node built-in test harness starts the production artifact on an OS-assigned loopback port, checks the home page, linked CSS/JavaScript and a missing route, then shuts down its own child. It is an HTTP smoke test, not browser rendering or functional security testing. The root .github/workflows/ci.yml prepares Node 24, lockfile install and the same check sequence, with read-only repository permissions and no deployment steps. It has not run on GitHub.

## LW-002 decisions and authorization boundaries

Read [ADR-001](docs/decisions/001-postgresql-orm.md), [ADR-002](docs/decisions/002-identity.md), the [access policy](docs/security/access-policy.md) and [threat model](docs/security/threat-model.md) before persistence or identity implementation. The selected local database baseline is the separately provisioned installed PostgreSQL 16 major; patch/driver compatibility and isolation are tested in LW-003. No existing cluster is to be reused or reset implicitly.

User-confirmed roles include attorneys, paralegals, legal administrative staff, Legal Administrator and leadership. Legal Administrator defaults to all tenant matters except explicit attorney exclusions. Paralegals default to matters assigned with an attorney; broad grants require explicit authorization, and billing needs its own assignment. Legal Administrator retains standing billing/invoice and counsel-handoff access even on a restricted matter through a dedicated minimal projection, not a full matter response. Matters, invoices and handoffs retain a responsible in-house attorney. This explicit exception supersedes the original blanket prohibition on default administrative content access.

Identity storage, membership bootstrap and tenant-domain transactions need distinct data boundaries. Never make the authentication adapter a reason to disable all tenant isolation. Optional social/SSO methods remain disabled until their identity mapping, assurance/MFA and revocation gates pass. Authentication is not matter authorization.
