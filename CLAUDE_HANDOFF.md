# Claude handoff — December 12, 2026

Continue this project as the senior full-stack developer. This is an execution handoff; inspect live files and Git state before making changes, then continue the current ticket. Do not restart the project or rebuild finished work.

## Workspace and required reading

- Git root: /Users/elisabethstahmann/Development/legal-matter-workspace
- Next.js app/npm root: legal-workspace/ beneath the Git root.
- Repository: https://github.com/estahmann/legal-matter-workspace
- Read root AGENTS.md, then legal-workspace/AGENTS.md, README.md, PROJECT_OVERVIEW.md, ARCHITECTURE.md, DEVELOPMENT_PLAN.md, DEVELOPMENT_STATUS.md, docs/blueprint.md, docs/tickets.csv, docs/decisions/_.md and docs/security/_.md.
- Original ZIP is unusable. User authorized replacement plan R1: 35 LW tickets/105 criteria. Do not recover/reinvent the old backlog, renumber tickets or mark unverified criteria complete.

## Current work

LW-001 foundation merged via PR #19; LW-002 architecture/access decisions merged via PR #20. Both passed hosted CI. LW-003 is In progress on codex/lw-003-tenant-database; other tickets remain Planned. Inspect git status/log/remote before changing branches. This branch is a WIP checkpoint, not complete and not ready to merge.

Database dependencies are installed/pinned: drizzle-orm 0.45.4, pg 8.23.1, server-only 0.0.1; dev tooling drizzle-kit 0.31.11, tsx 4.23.15, @types/pg 8.23.1. No database cluster, credentials, schema, migrations, seed or database tests exist yet. After installing these dependencies, npm run check passed on Node 24: formatting, lint, strict types, production build and all three HTTP smoke scenarios (four tests including the parent). No database behavior or migration tooling is implemented/tested yet; this passing check does not validate tenant isolation or resolve the audit findings.

npm audit currently reports four moderate findings in the Drizzle Kit development chain, rooted in nested esbuild <=0.24.2 (GHSA-67mh-4wv8-2f99). Root esbuild is 0.25.12; no override/fix has been applied. Inspect the exact tree/advisory, resolve appropriately and test tooling compatibility; do not blindly run npm audit fix --force or claim zero vulnerabilities.

## Complete LW-003

1. Provision a dedicated project-local PostgreSQL instance/database, isolated from existing projects. Homebrew PostgreSQL 16.13 tools are installed; the checked vendor table lists 16.16 as current minor. No existing clusters were examined/modified. Port 55432 was free when checked; verify again. Do not silently upgrade shared software or reuse/reset an unrelated database.
2. Add typed schema and reviewed versioned migrations for tenants, global user identity and memberships, constraints/indexes and two fictional tenants. Follow ADR-001: PostgreSQL/Drizzle/Kit/node-postgres, separate migration and restricted runtime credentials, transaction-local verified user/tenant context, fail-closed RLS. Keep identity/bootstrap access separate from domain authorization. Do not trust request-supplied tenant IDs as membership proof.
3. Add real PostgreSQL integration tests for cross-tenant reads/writes, absent/invalid context, nonmember/revoked membership, transaction rollback, tenant-local uniqueness and pool connection reuse. Runtime must not be owner, superuser or BYPASSRLS. No auth API bypass or public test identity route; actual sign-in is LW-004.
4. Document setup/start/stop/migration/seed/reset procedures with safeguards. Ignore runtime/data/secrets, provide safe .env.example entries, and never print credentials or confidential content. No existing file deletion without approval. Update CI to run real-database tests as well as existing app checks.
5. Satisfy all three ticket criteria, record exact evidence/limitations, update statuses and next readiness, and finish the ticket's branch/PR workflow. Keep scope incremental.

## Settled product and access rules

The product is an independent in-house legal workspace: capture more information while asking attorneys to do less. Browser/PWA is core; Microsoft/Google integrations and Outlook add-in are optional. Matter progress, urgency and risk are separate. Original attorney narrative, structured facts and executive reporting are separate linked layers. AI/voice suggestions require review/confirmation; no fabricated facts or legal conclusions.

Login decision for LW-004: self-hosted Better Auth, invitation-based independent email/password plus authenticator MFA/recovery. No Microsoft/Google account required. Optional social/SSO flows stay disabled until assurance, account linking, tenant mapping and revocation are tested; Better Auth credential MFA defaults do not automatically gate social login.

Authoritative details are in docs/security/access-policy.md:

- Roles include attorney, paralegal, legal administrative staff, Legal Administrator and leadership.
- Legal Administrator defaults to all matters within their tenant unless a controlling attorney restricts them. Attorney exclusions override ordinary roles/grants and cannot be self-removed.
- Paralegals default only to matters assigned with an attorney. Broader access needs an explicit authorized attorney/Legal Administrator grant.
- Paralegal matter assignment grants NO billing access. Billing needs its own scoped assignment, independently revocable.
- Legal Administrator always retains invoice-processing and in-house/outside-counsel handoff access, including an explicit narrow operational view for otherwise restricted matters; this does not expose all restricted narratives/documents.
- Matters, invoices and counsel handoffs retain an explicit responsible in-house attorney. No cross-tenant administrator access.
- AI updates are LW-026; LW-027 covers dictating narratives AND proposed field edits, tasks and calendar changes. Show transcript, before/after values, exact dates/timezones; resolve ambiguous people/dates; confirm before saving. No raw audio retained by default.

## Tooling and Git workflow

Use Node 24. Machine-local runtime exists at the Git root's .local/node24 and is ignored. From the app folder:

```sh
export PATH="$PWD/../.local/node24/node_modules/.bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
npm ci
npm run check
```

check runs formatting, lint, strict types, production build and HTTP smoke tests. Smoke tests use a temporary port and clean up their server. They do not test authentication, visual layout or tenant isolation. Add relevant database checks rather than treating smoke tests as sufficient. Refresh library documentation before using APIs; installed Next.js also includes docs under node_modules/next/dist/docs/.

One codex/lw-NNN-description branch per ticket. The user explicitly authorized ticket commits/pushes, PRs and merges to main AFTER passing relevant local and hosted CI checks. Do not push feature changes directly to main or merge incomplete work. Preserve original-repository/README.md and existing history. No force push, destructive reset or deletion. External deployment, purchases and paid accounts still require approval.

GitHub connector returned 403 creating PRs; authenticated gh CLI works outside restricted execution. No connector settings change is required while CLI works. Use structured PR bodies or a temporary file with gh --body-file. Verify actual branch/head/check/merge state, not assumptions from this handoff.

The app currently remains a public foundation page at http://localhost:3000 when its development server is running. Verify liveness and keep it running; do not assume an old PID is valid. The user wants a polished attorney home and spreadsheet-style matters later, not a claim those screens exist today. Proceed with LW-003 now without asking for permission again for routine authorized work.
