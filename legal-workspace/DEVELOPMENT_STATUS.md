# Development status — December 12, 2026

## Backlog amendment: design foundation and GitHub Issues

December 12, 2026, branch codex/lw-042-design-foundation-and-issues (from main at a01a14b). Planning and tooling only; no application code changed. The user asked whether UX/UI design tickets existed in GitHub Issues. None did: the only issues were #1–#18 from the original repository, which predate the replacement plan, and no LW ticket covered visual design, components or usability testing. The user chose both recommended options, recorded with tradeoffs in DEVELOPMENT_PLAN.md:

- **New ticket LW-042 (P0, M1, Ready, depends on LW-001): design foundation and key-flow prototypes.** It covers design tokens, WCAG 2.2 AA light and dark themes and base components in docs/design/; clickable prototypes of sign-in and two-step setup, the attorney home, the matter list with the concurrent-editing indicator and the contract record, reviewed by the user before LW-007, LW-009 and LW-013 build those screens; and a usability and accessibility test plan that makes no claim without evidence. LW-007 now depends on LW-042. The user asked for design to start alongside LW-004, so both are Ready.
- **GitHub Issues mirror tickets.csv.** Added npm run backlog:issues (scripts/backlog/sync-issues.ts). It parses tickets.csv as RFC 4180 CSV and compares each ticket with an issue titled "LW-NNN · Title": a generated body (goal, priority, milestone, dependencies linked to their issue numbers, numbered acceptance criteria and a pointer to the CSV as source of truth), the ticket, priority, milestone and status labels, and the state (closed when Done). Without flags it reports differences and exits 1; with --apply it creates labels and issues, then updates titles, labels, bodies and state. Every gh call takes an argument array with bodies on standard input, so no ticket text reaches a shell. Labels outside its managed set are left alone.
- **Old issues #1–#18 will be closed as not planned**, each with a comment naming the LW ticket(s) that replace it. Nothing is deleted.

Tradeoff recorded: the issue check is not a pull-request gate. A pull request that changes tickets.csv would always fail it, because issues reflect main until the change merges. The sync is therefore run with --apply after each backlog change merges, and the next status entry records the result. Automating that with a workflow on main would need an issue-write token in CI; that can be revisited once the backlog changes less often.

Verification: the backlog validation script confirmed the header, 42 tickets with contiguous IDs, 126 non-empty criteria, resolvable dependencies, no cycles, LW-001 to LW-003 Done, only LW-004 and LW-042 Ready, all others Planned, agreement with the plan's backlog table, and that the only differences from main are the new LW-042 row and LW-007's dependencies. npm run backlog:issues ran in check mode against the repository and reported all 42 tickets without an issue (exit 1), as expected before the first apply. LW-004 remains in progress on its own branch.

## Backlog amendment: concurrent matter editing

December 12, 2026, branch codex/lw-docs-concurrent-matter-editing (from main at b246fa0). Planning only; no application code changed. The user asked that people working on a matter must not accidentally overwrite each other's changes by being in the record at the same time. LW-008 and LW-009 already required conflict protection (a stale save is refused) but nothing prevented two people editing at once or showed who was editing. The user chose the recommended behaviour, recorded in DEVELOPMENT_PLAN.md with tradeoffs:

- Everyone with access can read the whole matter while it is edited. One person edits a section at a time; others see who is editing that section and can edit other sections.
- A lock ends on save, cancel, closing the page or 5 minutes without activity. The matter's responsible attorney or an attorney delegated control may take over sooner; the editor is told and their unsaved changes are kept as a private draft.
- Design defaults: server-enforced, tenant-scoped locks; the stale-save version check remains on every write path (bulk updates, imports, voice and AI proposals, integrations); lock and presence information is shown only to people who can already access the matter; takeovers are audited.

**LW-008 acceptance_3 and LW-009 acceptance_2 amended** to carry these rules; no other criterion changed. The documentation coverage plan adds an "If someone else is editing" page for the matters area.

Verification: the backlog validation script confirmed the header, 41 tickets with contiguous IDs, 123 non-empty criteria, resolvable dependencies, no cycles, LW-001 to LW-003 Done, only LW-004 Ready, all others Planned, agreement with the plan's backlog table, and that the only fields differing from main are LW-008 acceptance_3 and LW-009 acceptance_2. LW-004 remains the next Ready ticket and is in progress on its own branch.

## Process amendment: documentation standard

December 12, 2026, branch codex/lw-docs-user-guide-standard (from main at 90a8839). This is process work, not a ticket. The user directed: "we need documentation for everything, including user instructions." Before this change the Definition of Done said only "documentation is current", no ticket owned end-user documentation and the LW-025 pilot gate had no documentation check.

Changes:

- DEVELOPMENT_PLAN.md ticket execution rules now list the documentation each ticket owes: task-based end-user instructions by role (Legal Administrator tasks included) with a "What's new" entry, README runbooks, ARCHITECTURE.md and ADRs, security documents when controls change, and status evidence. The plan records the change as a process amendment. legal-workspace/AGENTS.md and the root AGENTS.md state that a ticket is not Done without its documentation, including user instructions.
- Added docs/documentation-standard.md for contributors: what each ticket owes and where it lives, writing and accessibility rules, the task page template, the "What's new" format, a pull request checklist and a coverage plan that maps ticket areas to guide pages and roles. The coverage plan is labelled a planning aid; tickets.csv still governs scope.
- Added docs/user-guide/README.md for end users, organized by the access policy's role names (five legal roles; Customer contract viewer, Vendor contract viewer, Contract requester and External signer). It describes only what exists. Nobody can sign in yet, so every role states that it has no tasks yet. It contains no ticket IDs and presents no planned feature as available.
- **LW-025 acceptance_3 amended**, in the same way as the contracts amendment. It now begins: "Complete security/restore and device checks and a documentation check confirming that the role-based user guide covers every pilot flow and matches the released screens; …". The rest of the criterion is unchanged.
- Added npm run docs:check (scripts/docs/check-docs.ts) to npm run check and therefore to CI. It fails on missing relative link or image targets, links leaving the repository, images without alt text, non-descriptive link text, bare-URL link text and user-guide links outside docs/user-guide/. Fenced and inline code are ignored. Heading anchors, external URLs and label accuracy are not checked; the pull request checklist covers those.
- Recorded the open product decision of how end users read the guide in DEVELOPMENT_PLAN.md with a recommendation and asked the user. The user chose the recommendation: Markdown in docs/user-guide/ is the single source of truth, shown in an in-app Help area to signed-in users once the application shell (LW-007) exists, with optional PDF export.
- The user also decided two LW-004 policies, recorded ahead of that ticket: sessions end after 8 hours in total or 30 minutes of inactivity, and a Legal Administrator may reset another person's two-step verification after they lose both their authenticator and recovery codes. The access policy and threat model T05 now state the conditions.

Verification:

- Backlog: a validation script parsed tickets.csv with a CSV parser and confirmed the header, 41 tickets with contiguous IDs, 123 non-empty criteria, resolvable dependencies, no cycles, LW-001 to LW-003 Done, only LW-004 Ready, all others Planned, agreement with the plan's backlog table, and that the only field differing from main is LW-025 acceptance_3.
- docs:check: 16 Markdown files, 72 links, 0 problems. npm run check passed on Node 24.24.0: formatting, docs:check, lint, strict types, production build and 4 smoke tests. A temporary probe page in docs/user-guide/ containing planted violations produced all 8 expected findings (non-descriptive text, missing page, developer-document link, external link, empty alt text, missing image, bare-URL text and the URL's external link) and ignored links inside inline code and a fenced block. The probe was then removed.
- Workflow evidence for the previous checkpoint: LW-003 merged through PR #21 as becd029 and the contracts amendment through PR #22 as 90a8839, each after both hosted Application checks passed; main CI passed on 90a8839.

No application code, ticket status, ticket count or dependency changed. Counts remain 41 tickets and 123 criteria. LW-004 remains the next Ready ticket.

## Backlog amendment: contracts, e-signature and migration

December 12, 2026, branch codex/lw-036-contracts-esign-migration-plan. Planning only; no application code changed. The user added a Contracts area, contract forms, built-in e-signature, matter and contract correspondence and a data-migration tool to the MVP, and answered the scoping questions recorded in DEVELOPMENT_PLAN.md. Added LW-036–041 (P0, Planned) and recorded explicit amendments to LW-021, LW-022 and LW-025. The backlog now has 41 tickets and 123 criteria. A script verified contiguous IDs, resolvable dependencies, an acyclic dependency graph, milestone ordering and that no P0 ticket depends on lower-priority work. Updated the blueprint, access policy (business viewers, requesters and external signers) and threat model (T17–T21). LW-004 remains the next Ready ticket; no criterion's completion status changed.

## LW-003 complete

December 12, 2026, branch codex/lw-003-tenant-database (continuing checkpoint 7f40942). All three criteria have local evidence below. Hosted CI results are recorded on the pull request, which merges only after they pass. LW-004 is now Ready; all later tickets remain Planned.

### Acceptance evidence

1. Criterion 1 — migrations, constraints, indexes, seed and procedures. db/migrations/0000_tenant_identity_foundation.sql is generated from lib/db/schema.ts and reviewed. It creates the identity and app schemas; identity.users (case-insensitive unique email, format and length checks); app.tenants (unique slug, format checks); app.tenant_memberships (composite primary key, active/revoked status with a revoked_at consistency check, partial index of active memberships by user); and app.business_units (tenant-scoped composite key, tenant-local unique code, composite foreign key requiring a same-tenant lead). db/migrations/0001_tenant_context_and_rls.sql is reviewed custom SQL for context functions, grants and row-level security. scripts/db/seed.ts idempotently seeds two fictional tenants (Harborview Manufacturing and Alderbrook Health Systems legal departments), four users on the reserved .test domain (including one member of both tenants and one revoked membership) and business units that deliberately share the code LIT. README.md "Local database" documents cluster init/start/stop/status, setup, migration, seed, guarded reset, tests and migration authoring.
2. Criterion 2 — tenant context from a verified membership, failing closed. lib/db/tenant-context.ts withTenantContext validates identifier shape, sets app.user_id and app.tenant_id transaction-locally on the transaction's connection, and requires app.current_tenant_id() to confirm an active membership before the caller's work runs; otherwise it throws a generic TenantContextError and rolls back. app.current_tenant_id() is SECURITY DEFINER with search_path pinned to pg_catalog, pg_temp and schema-qualified references. Row-level security is enabled and forced on all four tables with no PUBLIC policy. Missing, malformed, mismatched, revoked or forged context returns no rows and rejects writes, including when settings are written directly without the helper. Background jobs: no job runner exists yet. Jobs must call withTenantContext with a recorded actor, and a forged actor/tenant job payload is tested and rejected by the same database check.
3. Criterion 3 — real-database tests. tests/db/tenant-isolation.test.ts runs 24 tests against legal_workspace_test as the actual runtime and identity roles. Coverage: role attributes and ownership; forced RLS on every table; no CREATE, TEMPORARY or policy changes; pinned function search_path; absent, malformed and raw forged context; member, non-member, revoked and live revocation; cross-tenant select, insert, update, delete and tenant reassignment; composite foreign key; tenant-local uniqueness; rollback and committed visibility; reuse of one pooled backend across two tenants with no residual settings; and the identity-role boundary. Result: 24 passed, 0 failed. Mutation check: replacing the business-unit policy with USING (true) and removing the membership check from app.current_tenant_id() produced 14 failures; restoring from migrations returned 24 passes. No production credentials are used. Local passwords are generated per machine; CI generates role passwords per run against an ephemeral container.

### Security and supply-chain verification

- npm audit: 0 vulnerabilities across all dependencies, development tools included. The four moderate findings (GHSA-67mh-4wv8-2f99, nested esbuild 0.18.20 under drizzle-kit → @esbuild-kit/core-utils) are resolved by a scoped package.json override to the already-present esbuild 0.25.12. drizzle-kit's bundled CLI does not load @esbuild-kit, and core-utils uses only esbuild's transform API; its transform and drizzle-kit generation were verified after the override. npm audit fix --force was not used because it would downgrade drizzle-kit to 0.18.1.
- npm audit signatures: 380 packages have verified registry signatures and 100 have verified attestations.
- Secret scan: none of the generated password values appear in any tracked or committable file. The cluster data folder, its log, secrets.env (mode 600 in a mode-700 folder) and .env.local are git-ignored. Tooling prints role and database names only.
- Database roles: lw_app is not superuser, owner or BYPASSRLS and has only CONNECT on the database. lw_identity has no tenant-domain grants. Provisioning disables statement logging for its administrator session so a failed ALTER ROLE cannot write a password to the server log.
- CI (../.github/workflows/ci.yml) now also gates on npm audit --audit-level=moderate, npm audit signatures, a schema-to-migration drift check and npm run test:db against a disposable postgres:16 service container.
- npm run check passed locally on Node 24.24.0: formatting, lint, strict types, production build and 4 smoke tests.

### Architecture decisions made in this ticket

- business_units is the first tenant-domain table, chosen because business unit is already a planned matter field (LW-008). LW-008 owns extending it through new migrations; this ticket does not fix the matter model.
- Identity bootstrap: lw_identity can read all memberships and tenants so sign-in can list a user's tenants before tenant context exists. LW-004 should consider narrowing this to a single function returning one user's memberships.
- The runtime role can see identity rows only for members of the current tenant, including revoked members, for historical attribution.
- Tenant creation and membership administration are deliberately not runtime grants. Role administration belongs to LW-005/LW-020.
- Security policies live in reviewed SQL migrations rather than ORM declarations, per ADR-001. Published migrations are append-only. Migration 0001 was corrected before publication and both local databases were rebuilt from the final history.

### Limitations

- This is not a compliance certification. SOC 2 readiness remains a design goal, with its control register in LW-023.
- RLS cannot protect against a fully compromised runtime that sets context to a genuine member's user ID. Authenticity of the user ID depends on LW-004 server sessions; matter-level authorization and ethical walls are LW-005; audit events are LW-006.
- Local tools are Homebrew PostgreSQL 16.13, while the vendor lists 16.16 as the current minor; the shared installation was not changed. CI uses the postgres:16 image (current 16.x minor). Patch before any non-fictional data.
- Local and CI database connections are loopback-only without TLS, and ALTER ROLE transmits the new password to the server, which stores only a SCRAM verifier. Production transport security and hosting are LW-023 decisions.
- How Better Auth's user model maps to identity.users is an LW-004 decision.

### Local environment

The cluster runs on 127.0.0.1:55432 from ../.local/postgres16 and does not start automatically after a reboot (npm run db:cluster -- start). The development server PID recorded at handoff (77765) had exited, most likely with the earlier agent session; the log showed no crash. It was restarted detached as PID 91785, logging to ../.local/dev-server.log, and http://127.0.0.1:3000 returned 200. Check live state rather than relying on that PID.

## LW-002 design complete

December 12, 2026: completed all three design criteria. LW-003 is Ready; LW-004 onward remain Planned. This entry supersedes older current/next-ticket statements below.

1. Criterion 1: docs/decisions/001-postgresql-orm.md compares Drizzle/Prisma migrations, transactions, tenant enforcement, testing and operational cost, and selects PostgreSQL/Drizzle with reviewed SQL, restricted runtime credentials and transaction-local tenant context. Observed Homebrew PostgreSQL 16.13 tools; no database/cluster was inspected or changed. Version/driver/policy behavior must be tested in LW-003.
2. Criterion 2: docs/decisions/002-identity.md compares WorkOS, Auth0 and self-hosted Better Auth, including independent accounts, recovery/MFA, optional Microsoft/Google, SAML/OIDC, tenant mapping and dated vendor pricing sources. Selects Better Auth for local independent invite-based login/TOTP/recovery; no new provider account, package or paid service is required by the decision. It explicitly records that social-login MFA enforcement cannot be assumed from credential-flow defaults.
3. Criterion 3: docs/security/access-policy.md captures the user's administrator/paralegal/billing decisions, including restricted-matter operational exceptions and responsible attorney accountability. docs/security/threat-model.md maps 16 risks to controls and verification tickets spanning identity/bootstrap, tenant/matter/financial projections, invitations/recovery, source provenance, AI/voice, logs, providers and operations. No security tests are represented as passed merely because a control is documented.

Updated LW-005 and LW-016 criteria for user-authorized role/billing refinements without renumbering tickets or changing 35/105 counts. Updated active plan, blueprint, architecture, overview and agent instructions. No application source, installed dependencies, login or database implementation changed; local validation is formatting, document links, backlog/status/dependency consistency and diff checks, with hosted CI to run on this ticket PR.

Workflow evidence: LW-001 branch codex/lw-001-foundation was committed at 83449ea and merged via PR #19 into main at 0c6045a after both hosted Application checks passed. GitHub connector PR creation returned 403; authenticated GitHub CLI succeeded. LW-002 work is isolated on codex/lw-002-architecture-decisions. Ticket branches/PR merges are authorized; external deployment and paid services are not.

## Authorized GitHub workflow

December 12, 2026: the user requested a GitHub branch per ticket with integration into main. Adopted codex/lw-NNN-description branches, local checks, ticket branch push, pull request and merge only after required CI passes. LW-001 foundation is being published first; LW-002 research will continue on its own branch. This authorization supersedes earlier blanket restrictions on GitHub pushes, but does not authorize external deployment, purchases or paid accounts. Historical local-only statements below describe the state when their checks were recorded.

## Current implementation: LW-001 complete

December 12, 2026: completed LW-001 and made LW-002 Ready. All other replacement tickets remain Planned. This entry supersedes earlier current/next-ticket statements below; those sections retain setup and planning history.

### Acceptance evidence

1. **Canonical working tree:** moved original-repository/.git to the workspace root without moving the app. git rev-parse --show-toplevel resolves /Users/elisabethstahmann/Development/legal-matter-workspace. HEAD remains 83c763d1889be4ccf7340fd08a63d208c9d63f23 and origin remains https://github.com/estahmann/legal-matter-workspace.git. Compared original-repository/README.md bytes with git show HEAD:README.md: identical. The root and app READMEs remain present. No reset, source deletion, staging, commit or push occurred.
2. **Reproducible local checks:** on Node 24.24.0, npm ci exited 0 (0 vulnerabilities reported) and npm run check exited 0. That command passed repository formatting, ESLint, strict type generation/checking, production build and HTTP smoke testing. Existing startup paths and VS Code start/stop instructions remain valid; tasks also expose formatting, smoke testing and all checks. Runtime, node_modules, .next, generated next-env.d.ts, tsbuildinfo and private .env.local paths are ignored; .env.example, lockfile, workflow and test source remain eligible for Git. VS Code task JSON was parsed; GUI task execution was not separately automated.
3. **Formatting, smoke harness and prepared CI:** installed pinned Prettier 3.10.2 as the only new development dependency. Added shared root config/ignore files and tests/smoke.test.mjs, using no additional test framework. Three smoke scenarios passed (Node reports four tests including the parent): public home identity/scope, referenced CSS/JS asset delivery, and unknown-route HTTP 404. The test used an ephemeral production port and cleaned up its process. Root .github/workflows/ci.yml runs npm ci and npm run check on Node 24, using read-only contents permissions and no deploy/secret steps. Workflow YAML was parsed/formatted by Prettier; no hosted workflow run is claimed.

### Current layout

```text
legal-matter-workspace/           # canonical Git root, open in VS Code
├── .git/                        # preserved repository history/origin
├── .github/workflows/ci.yml      # prepared locally, not published
├── .prettierrc.json
├── .prettierignore
├── .gitignore
├── .vscode/tasks.json
├── AGENTS.md
├── README.md
├── .local/node24/               # ignored machine-local runtime
├── original-repository/README.md # original source, unchanged; no nested .git
└── legal-workspace/             # Next.js app / npm working directory
    ├── app/
    ├── tests/smoke.test.mjs
    ├── docs/{blueprint.md,tickets.csv}
    ├── .vscode/tasks.json
    ├── package.json
    ├── package-lock.json
    └── project documentation and existing configuration
```

### Limits and next work

After the clean checks, curl confirmed http://localhost:3000 still returns HTTP 200; the original development listener remains PID 63333 at this observation. Confirm live process identity before any later stop operation. The smoke test did not stop or reuse it.

No domain feature, database, authentication, AI or voice implementation was added. No confidential data was used. Tests verify HTTP delivery of the current foundation; they do not establish visual browser correctness, tenant isolation or production readiness. Future source changes need the relevant functional/security tests.

Next is LW-002: evaluate ORM and authentication choices and record the threat model before implementation. Local Git changes remain uncommitted and unpublished; no external deployment or paid services were used.

## Latest amendment: voice-driven changes

December 12, 2026: user approved expanding LW-027 from narrative dictation to reviewable matter-field edits, task creation/assignment and calendar creation/editing. Updated its three criteria, added LW-026 as a dependency, and aligned the plan, blueprint, overview and architecture. Status remains Planned/P1; no voice functionality was implemented or provider selected. Ticket/criterion counts remain 35/105. Next implementation ticket remains LW-001.

Validated unique IDs, populated criteria, dependency references, acyclic ordering, plan/CSV consistency and local documentation links after the amendment. No application code or dependencies changed; application checks were not rerun for this documentation-only change.

## Latest update: replacement plan R1

The user reported that the ZIP is unusable and explicitly authorized a new development plan. Created DEVELOPMENT_PLAN.md, docs/blueprint.md and docs/tickets.csv from the supplied requirements and adoption/Outlook conversation. The active backlog has 35 new LW tickets and 105 new acceptance criteria; these are not recovered Version 2 IDs or criteria. The missing ZIP is no longer a development blocker.

LW-001 is Ready; LW-002 through LW-035 are Planned. No replacement ticket is In progress or Done, and no feature functionality was added in this planning update. Updated AGENTS.md, README.md, PROJECT_OVERVIEW.md and ARCHITECTURE.md to use the replacement sources.

Next: LW-001 — canonical local project and quality baseline. Its initial setup evidence below is partial; Git consolidation, formatting, a meaningful smoke test and locally prepared CI configuration remain open. ORM/auth decisions follow in LW-002. The app remains separate from the original repository clone; no GitHub push, deployment, purchase or account creation occurred.

Planning validation: checked CSV field/ID uniqueness, nonempty goals and all 105 criteria, resolvable dependencies, acyclic graph, initial readiness states, plan/backlog coverage and relative Markdown file links. No application files or dependencies changed, so the earlier application checks below were not rerun for this documentation-only update. The server state and PID below are historical setup observations; do not assume an old PID is still valid.

## Initial setup evidence (historical)

## Outcome

Phase 1 local foundation is running. Verified HTTP 200 and expected page text at http://127.0.0.1:3000 and HTTP 200 at http://localhost:3000 using curl outside the execution sandbox. Development server remains running (initial listener PID 63333; confirm before stopping as PIDs change). Browser rendering was not visually inspected.

## Environment and initial diagnosis

The opened parent workspace was empty, with no package.json or nested app and no listener on port 3000. Searches of Development, Downloads, Documents and Desktop found no legal-workspace ZIP, blueprint.html or tickets.csv. This explains the connection refusal in the inspected local state; there was no application server to connect to.

Installed: macOS, Node 26.12.1, npm 11.20.0, Git 2.50.1 (Apple Git-155), gh CLI, and an existing nvm directory. Node 24 was absent initially. Downloaded Node 24.24.0 into ../.local/node24 and tested with it, leaving global Node unchanged. .nvmrc targets 24. Next.js declares Node >=20.9.0; the app narrows its supported range to >=24 <27.

## Existing GitHub repository

User supplied https://github.com/estahmann/legal-matter-workspace and subsequently made it public. The connector returned 404 and sandboxed gh auth status reported an invalid login, but read-only Git access outside the sandbox succeeded. Cloned separately into ../original-repository. Inspected main at 83c763d1889be4ccf7340fd08a63d208c9d63f23 (Initial commit); its only tracked file is README.md, containing the project title and a short description. No other remote branches appeared. No code, blueprint, tickets or publish script exist in that inspected checkout. No GitHub files or settings were changed by this session.

## Implemented and fixed

- Created the authorized fallback in legal-workspace with Next.js 16.5.1, React/React DOM 19.3.1, TypeScript 5.9.3 strict mode, Tailwind 4.3.3 and ESLint 10.17.0.
- Generated and synchronized package-lock.json, then completed npm ci using Node 24.24.0. Install audit reported 0 vulnerabilities; this is not a security assessment.
- Added a small responsive public foundation page, system fonts, dark color scheme support, no legal data or account functionality.
- Set turbopack.root explicitly to the application directory to prevent parent-folder lockfiles from expanding the inferred root. No unrelated lockfiles were changed.
- Bound npm run dev to 127.0.0.1:3000 and left it running.
- Added VS Code tasks at parent and app levels: Start development server, Check types, Lint, Build. Tasks select the workspace-local Node 24 runtime when available. Task JSON was parsed; VS Code UI execution was not separately tested.
- Added overview, architecture, plan, status, coding instructions, .nvmrc and .env.example. No secrets or environment variables are required for this page.

The execution sandbox initially blocked npm DNS and Turbopack local worker ports. Authorized execution outside the sandbox resolved those restrictions. These were agent execution restrictions, not evidence of a broken Mac network or framework defect.

## Verification

All on Node 24.24.0:

- npm ci: exit 0; 0 reported vulnerabilities.
- npm run lint: exit 0.
- npm run typecheck: exit 0 (route type generation and strict TypeScript).
- npm run build: exit 0; / and /_not-found generated.
- npm run dev: ready; curl GET / returned HTTP 200 at both URLs above.
- Returned HTML contains the application title and foundation page headings.

npm ls --depth=0 resolved all declared dependencies, with optional Sharp/WASM support packages (@emnapi/runtime, @img/sharp-wasm32, tslib) displayed as extraneous after the clean install. No required dependency was reported missing. No functional or browser automation suite exists yet; the foundation has no data operations to exercise.

## Missing and intentionally unimplemented

Original docs/blueprint.html (reported Version 2), docs/tickets.csv (reported 26 tickets, 78 criteria), docs/publish.py and the original application are unavailable. Their contents/counts cannot be independently verified. No original ticket is marked complete.

Authentication/MFA/SSO, PostgreSQL and ORM, tenant isolation, matter permissions/ethical walls, audit/retention/legal holds, service/API layer, dashboard, matters, tasks, calendar, integrations, reporting, AI, PWA and login startup are not implemented. shadcn/ui, Lucide, TanStack Table, Prettier, automated feature tests and GitHub Actions are not installed/configured. Database and auth decisions remain open; no paid dependencies introduced. Do not use this foundation for confidential data.

The fallback app has not been committed or linked to the remote; the original repository checkout is preserved separately. Publication/deployment needs explicit approval.

## Current structure

```text
legal-matter-workspace/           # folder open in VS Code
├── README.md
├── .gitignore
├── .vscode/tasks.json
├── .local/node24/                # ignored machine-local runtime
├── original-repository/          # GitHub checkout: .git + original README only
└── legal-workspace/              # application root; run npm here
    ├── app/{page.tsx,layout.tsx,globals.css,favicon.ico}
    ├── public/                  # scaffold assets retained
    ├── .vscode/tasks.json
    ├── .env.example
    ├── .nvmrc
    ├── package.json
    ├── package-lock.json
    ├── next.config.ts
    ├── tsconfig.json
    ├── eslint.config.mjs
    ├── README.md
    ├── PROJECT_OVERVIEW.md
    ├── ARCHITECTURE.md
    ├── DEVELOPMENT_PLAN.md
    ├── DEVELOPMENT_STATUS.md
    ├── AGENTS.md
    ├── node_modules/            # generated, ignored
    └── .next/                   # generated, ignored
```

## Start, stop and next work

See README.md for exact terminal commands and VS Code tasks. To stop the initial agent-started server, first run lsof -nP -iTCP:3000 -sTCP:LISTEN and confirm PID 63333 belongs to this application's next-server process, then run kill -TERM 63333. After restarting from your own terminal, Control+C stops it. For a VS Code task, use Terminal → Terminate Task, then run the Start development server task again. No automatic reboot startup was configured.

The initial recommendation to recover the old ZIP has been superseded by user-authorized replacement plan R1 above. Start with LW-001 and follow docs/tickets.csv dependencies. If the original files are recovered later, compare and map their requirements without silently replacing the LW backlog.
