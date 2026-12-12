# Development status — December 12, 2026

## Handoff checkpoint: LW-003 in progress

December 12, 2026: work continued on codex/lw-003-tenant-database. LW-002 was merged through PR #20 at 0dcd22d after both hosted checks passed. Added pinned drizzle-orm 0.45.4, pg 8.23.1, server-only 0.0.1, drizzle-kit 0.31.11, tsx 4.23.15 and @types/pg 8.23.1 to package.json/lockfile. Only dependencies and handoff/status documents changed in this checkpoint.

No database cluster, credentials, schema, migrations, seed or database tests have been created. None of LW-003's three acceptance criteria is complete. After the dependency additions, npm run check passed on Node 24: formatting, lint, strict types, production build and three HTTP smoke scenarios (four tests including the parent). No database integration/migration behavior is implemented or tested; these checks do not close the audit findings or prove tenant isolation. Resume using ../CLAUDE_HANDOFF.md.

Actual npm audit result after installation: four moderate reports in the Drizzle Kit development-tool chain, rooted in nested esbuild <=0.24.2 (GHSA-67mh-4wv8-2f99). The top-level esbuild is 0.25.12, but the nested dependency remains vulnerable. No override, downgrade or forced audit fix has been applied. Resolve or explicitly document the development-tool exposure and validate migration generation; do not claim a clean audit.

Read-only inspection found PostgreSQL 16.13 tools and port 55432 unoccupied at that moment. The vendor version table lists 16.16 as current for major 16; do not silently upgrade a shared installation or claim 16.13 is current. Prefer an isolated project-local loopback cluster with fictional fixtures; evaluate patch handling before release. No existing database was inspected or changed. No credentials were created by this work.

The existing development server was last confirmed on port 3000 before this ticket; check live state rather than assume it is still running. The user's ticket-branch/PR/CI/merge workflow remains authorized. This WIP checkpoint is not an accepted feature or a reason to merge LW-003.

## Current ticket: LW-002 design complete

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
