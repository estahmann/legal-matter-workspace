# Claude handoff — December 12, 2026

Continue this project as the senior full-stack developer and product architect. This is an execution handoff; inspect live files and Git state before making changes, then continue the current ticket. Do not restart the project or rebuild finished work.

## Workspace and required reading

- Git root: /Users/elisabethstahmann/Development/legal-matter-workspace
- Next.js app/npm root: legal-workspace/ beneath the Git root.
- Repository: https://github.com/estahmann/legal-matter-workspace
- Read root AGENTS.md, then legal-workspace/AGENTS.md, README.md, PROJECT_OVERVIEW.md, ARCHITECTURE.md, DEVELOPMENT_PLAN.md, DEVELOPMENT_STATUS.md, docs/blueprint.md, docs/tickets.csv, docs/documentation-standard.md, docs/user-guide/README.md, `docs/decisions/*.md` and `docs/security/*.md`.
- Original ZIP is unusable. User authorized replacement plan R1: 42 LW tickets/126 criteria after the December 12 contracts (LW-036–041) and design (LW-042) amendments. Do not recover/reinvent the old backlog, renumber tickets or mark unverified criteria complete.

## Current state

LW-001 merged via PR #19, LW-002 via PR #20 and LW-003 (PostgreSQL tenant and membership foundation) via PR #21 as becd029, each after hosted CI passed; criterion evidence is in legal-workspace/DEVELOPMENT_STATUS.md. PR #22 merged as 90a8839 and added LW-036–041 to the backlog (contracts amendment below). The documentation standard below was merged from codex/lw-docs-user-guide-standard (PR #23), and the concurrent matter editing amendment from codex/lw-docs-concurrent-matter-editing. LW-004 and LW-042 (design foundation, started in parallel at the user's request) are Ready; all other tickets remain Planned. GitHub Issues mirror tickets.csv through `npm run backlog:issues` (the CSV governs; old issues #1–#18 were closed with pointers to their replacements). Always verify pull request, CI and merge state with gh and git rather than trusting this file.

Implemented by LW-003: a dedicated loopback-only PostgreSQL 16 cluster in .local/postgres16 (port 55432, generated credentials in a mode-600 secrets.env, never printed); reviewed Drizzle migrations; roles lw_migrator (owner), lw_app (runtime: not superuser, owner or BYPASSRLS) and lw_identity (sign-in bootstrap, no tenant-domain grants); forced row-level security keyed to app.current_tenant_id(), which is NULL unless the transaction's user has an active membership in the requested tenant; lib/db/tenant-context.ts withTenantContext; a fictional two-tenant seed; and 24 real-database isolation tests (npm run test:db). ARCHITECTURE.md lists the rules every new tenant-domain table must follow. The drizzle-kit esbuild advisory is resolved by a scoped npm override; npm audit reports 0 vulnerabilities. CI gates on audit, registry signatures, npm run check, schema/migration drift and the database tests.

## Next: LW-004 independent sign-in and MFA

1. Check current Better Auth documentation and pin a stable version before writing code. Keep npm audit clean; CI now fails on moderate or higher advisories.
2. A verified server session supplies the user ID passed to withTenantContext. Never accept a user ID from request input; the requested tenant may be user-selected because the database verifies membership.
3. Decide and document how Better Auth's user model maps to identity.users. Its own tables need reviewed migrations in the identity schema, forced RLS and grants to lw_identity only. Consider narrowing lw_identity's table-wide membership read to a function returning one user's memberships.
4. User decisions (December 12, 2026): sessions end after 8 hours in total or 30 minutes of inactivity, whichever comes first; a Legal Administrator may reset another person's two-step verification only under the conditions in the access policy's "Two-step verification reset" section (never their own, only for people whose memberships are all in that tenant, password still required, sessions revoked, audited, owner notified).
5. Cover success, expired/replayed tokens, abuse limits and session revocation in tests. No public test-identity route or authentication bypass.
6. Ship the documentation it owes under the standard: user instructions for accepting an invitation, signing in and out, setting up two-step verification and recovering access; Legal Administrator instructions for inviting people and revoking access; the first "What's new" entry (docs/user-guide/whats-new.md, linked from the guide README); README runbooks; ARCHITECTURE.md; an identity-mapping ADR or ADR-002 update; and security documents if controls change.

## Documentation standard (December 12, 2026)

The user directed "documentation for everything, including user instructions." A ticket is not Done without the documentation it owes, listed in the DEVELOPMENT_PLAN.md ticket execution rules and detailed in legal-workspace/docs/documentation-standard.md: locations, writing and accessibility rules, the task page template, the "What's new" format, the pull request checklist (paste it into every PR) and a coverage plan of guide pages by ticket area. End-user pages live in legal-workspace/docs/user-guide/, organized by the access policy's role names. They describe only released screens, contain no ticket IDs, quote UI labels exactly in bold and link only to other guide pages. npm run docs:check (part of npm run check and CI) enforces links, alt text and link text. LW-025 acceptance_3 now includes a documentation check. The user decided that end users read the guide in an in-app Help area for signed-in users (built in LW-007), with the Markdown as the single source of truth and optional PDF export; sign-in and recovery help belongs on those screens.

## Contracts amendment (December 12, 2026)

The user added a Contracts area (customer and vendor contract databases with reporting), contract request intake and templates, built-in e-signature with optional customer-selected providers, matter and contract correspondence, and a data-migration tool to the MVP as LW-036–041 (P0, Planned). Their scoping answers are recorded in legal-workspace/DEVELOPMENT_PLAN.md (scope amendment section), the access policy (business viewers, requesters, external signers) and threat model T17–T21. Legal-role access to contracts extends the matter defaults as a design default to confirm with the user during LW-036. Paid provider accounts still need explicit approval, and importing real department data stays gated by LW-025.

## Quality bar (user direction, December 12, 2026)

Make decisions as a senior product architect and record tradeoffs. No sloppy code: self-review before presenting, no unchecked casts, no string-built SQL even in tests, no unneeded privileges. The app must be professional-grade for attorneys and legal staff. Every automated gate must pass before work is called done; never claim formal compliance without evidence. Ask the user about decisions that are genuinely theirs.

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

The app remains a public foundation page at http://127.0.0.1:3000 when its development server is running. On December 12 the server was restarted detached (log: .local/dev-server.log) after the previous instance exited with an earlier agent session. Verify liveness and keep it running; never assume a recorded PID is valid or stop an unknown port owner. The user wants a polished attorney home and spreadsheet-style matters later, not a claim those screens exist today.
