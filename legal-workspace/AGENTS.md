<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules

Read README.md, PROJECT_OVERVIEW.md, ARCHITECTURE.md, DEVELOPMENT_PLAN.md, docs/blueprint.md, docs/tickets.csv and DEVELOPMENT_STATUS.md before work. On December 12, 2026 the user authorized a new plan because the original ZIP is unusable. Replacement plan R1 and its LW-001 through LW-042 tickets now govern development (LW-036–041 were added by the user's December 12, 2026 contracts amendment and LW-042 by the design amendment). Recovery of the original files is not a blocker. These are new IDs and 126 criteria, not a reconstruction of the reported 26 original tickets. Preserve replacement IDs, dependencies and criteria; record any later reconciliation explicitly. Never invent completion. LW-001 through LW-004 are Done and LW-005 and LW-042 are Ready; see ../CLAUDE_HANDOFF.md for the current checkpoint. Read the docs/decisions ADRs, docs/security/access-policy.md and docs/security/threat-model.md before implementation. PostgreSQL/Drizzle tenant isolation is implemented and tested at the database layer (LW-003); every new tenant-domain table must follow the rules in ARCHITECTURE.md. Sign-in is implemented with self-hosted Better Auth (LW-004, ADR-003): protected pages and actions start with the guards in lib/auth/session.ts, and the verified session is the only source of the user ID. User-confirmed administrator, paralegal and separate billing rules in the access policy supersede earlier blanket role assumptions. Use current backlog/status rather than restarting completed work.

Documentation is part of every ticket. A ticket is not Done until its pull request contains the documentation it owes under the DEVELOPMENT_PLAN.md ticket execution rules and docs/documentation-standard.md: task-based end-user instructions by role in docs/user-guide/ for anything a person sees or does (Legal Administrator tasks included) with a "What's new" entry, README runbooks, ARCHITECTURE.md and ADRs, security documents when controls change, and DEVELOPMENT_STATUS.md evidence. User instructions describe only released screens, quote UI labels exactly in bold and use fictional examples. Change a guide page in the same pull request as the screen it describes.

Work incrementally. Keep business logic out of UI, strict TypeScript enabled, and integrations optional. Use fictional data only. Never put confidential content in logs or on unauthenticated screens, hardcode credentials, or commit secrets. Tenant and matter authorization must precede legal-data features. AI proposals need attorney review before applying structured changes.

The user authorized ticket branches, commits/pushes and pull-request merges to main on December 12, 2026. Use codex/lw-NNN-description for each ticket, run relevant checks before pushing, and merge only after required CI passes; do not push feature changes directly to main. Do not delete existing files, deploy externally, purchase services or create paid accounts without explicit approval. Run checks relevant to changes and update status documentation with actual evidence and limitations. No agent delegation is requested by these rules.
