# Claude handoff — December 13, 2026

Continue this project as the senior full-stack developer and product architect. This is an execution handoff; inspect live files and Git state before making changes, then continue the current ticket. Do not restart the project or rebuild finished work.

## Workspace and required reading

- Git root: /Users/elisabethstahmann/Development/legal-matter-workspace
- Next.js app/npm root: legal-workspace/ beneath the Git root.
- Repository: https://github.com/estahmann/legal-matter-workspace
- Read root AGENTS.md, then legal-workspace/AGENTS.md, README.md, PROJECT_OVERVIEW.md, ARCHITECTURE.md, DEVELOPMENT_PLAN.md, DEVELOPMENT_STATUS.md, docs/blueprint.md, docs/tickets.csv, docs/documentation-standard.md, docs/user-guide/README.md, `docs/decisions/*.md` and `docs/security/*.md`.
- Original ZIP is unusable. User authorized replacement plan R1: 42 LW tickets/126 criteria after the December 12 contracts (LW-036–041) and design (LW-042) amendments. Do not recover/reinvent the old backlog, renumber tickets or mark unverified criteria complete.

## Current state

LW-001 merged via PR #19, LW-002 via PR #20 and LW-003 (PostgreSQL tenant and membership foundation) via PR #21 as becd029, each after hosted CI passed; criterion evidence is in legal-workspace/DEVELOPMENT_STATUS.md. PR #22 merged as 90a8839 and added LW-036–041 to the backlog (contracts amendment below). The documentation standard below was merged from codex/lw-docs-user-guide-standard (PR #23), and the concurrent matter editing amendment from codex/lw-docs-concurrent-matter-editing. LW-004 (independent sign-in) merged via PR #68 as 79b7883 and the LW-042 design port via PR #69 as fc86de6 on December 13, 2026, each after hosted CI passed; the issue sync then closed #29 and marked #30 Ready. LW-005 and LW-042 (design foundation, started in parallel at the user's request) are Ready; all other tickets remain Planned. GitHub Issues mirror tickets.csv through `npm run backlog:issues` (the CSV governs; old issues #1–#18 were closed with pointers to their replacements). Always verify pull request, CI and merge state with gh and git rather than trusting this file.

Implemented by LW-003: a dedicated loopback-only PostgreSQL 16 cluster in .local/postgres16 (port 55432, generated credentials in a mode-600 secrets.env, never printed); reviewed Drizzle migrations; roles lw_migrator (owner), lw_app (runtime: not superuser, owner or BYPASSRLS) and lw_identity (sign-in bootstrap, no tenant-domain grants); forced row-level security keyed to app.current_tenant_id(), which is NULL unless the transaction's user has an active membership in the requested tenant; lib/db/tenant-context.ts withTenantContext; a fictional two-tenant seed; and 24 real-database isolation tests (npm run test:db). ARCHITECTURE.md lists the rules every new tenant-domain table must follow. The drizzle-kit esbuild advisory is resolved by a scoped npm override; npm audit reports 0 vulnerabilities. CI gates on audit, registry signatures, npm run check, schema/migration drift and the database tests.

## LW-004 (sign-in) and what comes next

LW-004 is Done and merged (PR #68). It delivered self-hosted Better Auth 1.7.30 sign-in by invitation, authenticator-app two-step verification with one-time codes and recovery codes, 8-hour and 30-minute session limits, a People page for Legal Administrators, automatic notices through a transactional outbox, and an operator two-step reset. Read [ADR-003](legal-workspace/docs/decisions/003-identity-mapping-and-sign-in.md) before touching sign-in; ARCHITECTURE.md lists the rules new code must follow. The guards in lib/auth/session.ts (requireVerified, requireWorkspace, requireLegalAdministrator) start every protected page and action, and the verified session is the only source of the user ID for withTenantContext.

Local sign-in: README.md "Local sign-in". In short: .env.local holds the lw_identity password and a generated BETTER_AUTH_SECRET; `npm run auth:bootstrap` invites a fictional Legal Administrator; emails are .eml files in .local/mailbox; `npm run auth:reset-two-step` is the operator reset. Production sign-in deliberately refuses to start until LW-023 provides mail, a trusted proxy and secrets.

The post-merge issue sync is done and recorded in DEVELOPMENT_STATUS.md. Next tickets:

1. **LW-005 matter authorization and ethical walls (Ready).** Build on requireWorkspace() and the roles from app.membership_roles. The access policy's authorization order, attorney exclusions and the Legal Administrator billing projection are authoritative.
2. **LW-042 design foundation (Ready, in progress).** The user approved a design system on December 13, 2026 (a private artifact) and PR #69 ported it: tokens in app/globals.css (WCAG 2.2 AA in both themes, ratios in docs/design/foundation.md), bundled Source Serif 4 (the user's choice), restyled screens, and ConfirmStep, Logo, Icon and DayLog in components/ui. DayLog is not on any screen yet. Still owed: shared table and dialog components, matter list and contract record prototypes for the user's review, and the usability and accessibility test plan. The user's "The Crawl Space" design system was deliberately not used, because it resembles another brand.

Known limitations to carry forward: two-step setup needs JavaScript; the CSP is LW-021's; no browser-rendered accessibility test has run yet.

## Documentation standard (December 12, 2026)

The user directed "documentation for everything, including user instructions." A ticket is not Done without the documentation it owes, listed in the DEVELOPMENT_PLAN.md ticket execution rules and detailed in legal-workspace/docs/documentation-standard.md: locations, writing and accessibility rules, the task page template, the "What's new" format, the pull request checklist (paste it into every PR) and a coverage plan of guide pages by ticket area. End-user pages live in legal-workspace/docs/user-guide/, organized by the access policy's role names. They describe only released screens, contain no ticket IDs, quote UI labels exactly in bold and link only to other guide pages. npm run docs:check (part of npm run check and CI) enforces links, alt text and link text. LW-025 acceptance_3 now includes a documentation check. The user decided that end users read the guide in an in-app Help area for signed-in users (built in LW-007), with the Markdown as the single source of truth and optional PDF export; sign-in and recovery help belongs on those screens.

## Contracts amendment (December 12, 2026)

The user added a Contracts area (customer and vendor contract databases with reporting), contract request intake and templates, built-in e-signature with optional customer-selected providers, matter and contract correspondence, and a data-migration tool to the MVP as LW-036–041 (P0, Planned). Their scoping answers are recorded in legal-workspace/DEVELOPMENT_PLAN.md (scope amendment section), the access policy (business viewers, requesters, external signers) and threat model T17–T21. Legal-role access to contracts extends the matter defaults as a design default to confirm with the user during LW-036. Paid provider accounts still need explicit approval, and importing real department data stays gated by LW-025.

## Quality bar (user direction, December 12, 2026)

Make decisions as a senior product architect and record tradeoffs. No sloppy code: self-review before presenting, no unchecked casts, no string-built SQL even in tests, no unneeded privileges. The app must be professional-grade for attorneys and legal staff. Every automated gate must pass before work is called done; never claim formal compliance without evidence. Ask the user about decisions that are genuinely theirs.

## Settled product and access rules

**Product name: Legal Workspaces** (user direction, December 12, 2026). Use it in everything a person reads: screens, page titles, emails, the authenticator issuer, the user guide and READMEs. Internal identifiers keep their names: the legal-workspace/ folder, the npm package, the legal_workspace_dev/test databases, the lw_* roles, the `lw` cookie prefix and the repository name. Renaming those would break existing local databases, sessions and links without any benefit to a user.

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
- Concurrent matter editing (user decision, December 12, 2026; LW-008 acceptance_3 and LW-009 acceptance_2 amended): everyone with access can read a matter while it is edited; one editor per section with "who is editing" shown; the lock ends on save, cancel, page close or 5 minutes idle, and only the responsible or delegated controlling attorney may take over sooner (audited, editor told, unsaved changes kept as their private draft). A stale-save version check stays underneath on every write path. See the DEVELOPMENT_PLAN.md scope amendment.

## Tooling and Git workflow

Use Node 24. Machine-local runtime exists at the Git root's .local/node24 and is ignored. From the app folder:

```sh
export PATH="$PWD/../.local/node24/node_modules/.bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
npm ci
npm run check
npm run db:cluster -- start   # local PostgreSQL; does not start after reboot
npm run test:db
```

check runs formatting, lint, strict types, production build and HTTP smoke tests; it needs no database. test:db resets, migrates and seeds legal_workspace_test, then runs the isolation tests as the restricted roles. Refresh library documentation before using APIs; installed Next.js also includes docs under node_modules/next/dist/docs/.

One codex/lw-NNN-description branch per ticket. The user explicitly authorized ticket commits/pushes, PRs and merges to main AFTER passing relevant local and hosted CI checks. Do not push feature changes directly to main or merge incomplete work. Preserve original-repository/README.md and existing history. No force push, destructive reset or deletion. External deployment, purchases and paid accounts still require approval.

GitHub connector returned 403 creating PRs; authenticated gh CLI works outside restricted execution. Use structured PR bodies or a temporary file with gh --body-file. Verify actual branch/head/check/merge state, not assumptions from this handoff.

The app serves a public home page and the sign-in screens at http://127.0.0.1:3000 when its development server is running. At the end of the LW-004 session the user's own `next dev` (PID 62734) was listening there; the earlier agent-started PID 91785 no longer exists. Only one `next dev` may run per project folder. Verify liveness and keep it running; never assume a recorded PID is valid or stop an unknown port owner. The user wants a polished attorney home and spreadsheet-style matters later, not a claim those screens exist today.
