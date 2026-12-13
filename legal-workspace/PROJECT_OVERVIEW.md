# Legal Workspaces

Platform-independent SaaS for in-house legal teams. Principle: capture more information while asking attorneys to do less.

The current implementation is a local, public foundation page only. No legal data, accounts, integrations, paid services, deployment, or AI processing is connected.

Planned MVP: independent authentication, tenant and matter isolation, attorney dashboard, matters, tasks/deadlines, independent calendar with optional Microsoft/Google adapters, desktop PWA, attorney updates, leadership reporting, and security controls. Expansion includes AI proposals, dictation, email, meeting preparation and court monitoring.

Preserve three layers: original attorney narrative, structured facts, and executive reporting. AI proposals need review and confirmation; never fabricate facts or conclusions. Progress, urgency, and risk remain separate.

The user describes a Version 2 blueprint, 26 tickets, and 78 acceptance criteria. The source archive and those documents were not found. No original ticket IDs, requirements, dependencies, or completion statuses have been reconstructed.

The GitHub repository initially contained only README.md. During LW-001 its Git metadata was moved to the parent workspace root, bringing the app and docs into that working tree without changing history or origin. ../original-repository/README.md preserves the original README unchanged; this folder is now a historical source directory rather than a separate checkout.

## Active plan — December 12, 2026

The user authorized a new development plan after reporting that the original ZIP no longer works. [Replacement plan R1](DEVELOPMENT_PLAN.md), [blueprint](docs/blueprint.md) and [ticket backlog](docs/tickets.csv) now govern work. The original source is no longer a prerequisite; its reported counts remain historical and unverified. LW-001 through LW-003 are complete, and LW-004 (sign-in) and LW-042 (design foundation) are Ready; see ../CLAUDE_HANDOFF.md for the current checkpoint. A tenant-isolated local database foundation exists with fictional data only; the application still has no authentication or confidential matter functionality. On December 12, 2026 the user also added a Contracts area (customer and vendor contract databases with reporting), contract request intake and templates, built-in e-signature, matter and contract correspondence and a data-migration tool to the MVP as LW-036–041. Documentation is part of every ticket: the [documentation standard](docs/documentation-standard.md) requires user instructions by role in the [user guide](docs/user-guide/README.md), alongside runbooks, architecture records, security documents and status evidence.

The supplied adoption conversation strengthens the work-capture and usability thesis: the attorney home answers daily work questions, the matter list supports spreadsheet-speed maintenance, and leadership gets source-linked reporting. An Outlook add-in is a P1 optional interface over the same permission-controlled services. Independent accounts and calendar remain core; Microsoft/Google services are optional.

Voice expansion (LW-027, P1): dictate narrative updates or propose changes to matter fields, task creation/assignment and calendar entries. Editable transcription, explicit target/date resolution and user-confirmed before/after review precede saving; typed controls remain available. This is planned functionality.

LW-002 selects PostgreSQL/Drizzle and independent invite-based email/password plus authenticator MFA through self-hosted Better Auth. Optional Microsoft/Google/SSO sign-in is gated by separate verification. Roles and billing refinements are defined in [the access policy](docs/security/access-policy.md): paralegals have assigned matter access and separately assigned billing; Legal Administrator has tenant-wide defaults subject to attorney restrictions and the explicit standing billing/handoff exception. These are design decisions, not implemented account or billing features.
