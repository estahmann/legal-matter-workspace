# Replacement development plan — R1

Created December 12, 2026 at the user's explicit direction after the original ZIP became unusable. This plan is authoritative for new work. It is based on the original pasted requirements and the additional Outlook/adoption conversation supplied in this session. It is not the missing Version 2 blueprint and does not reconstruct its ticket IDs or acceptance criteria.

## Product goal

Matter management should be a natural byproduct of legal work. Capture more information while asking attorneys to do less. Attorneys need a useful daily home; legal operations needs fast spreadsheet-style editing; leadership needs permission-aware reporting tied to original sources. Outlook is an optional additional interface over the same system. Independent accounts, internal calendar and core matter access must work with neither Microsoft nor Google.

Use the [replacement blueprint](docs/blueprint.md) for product and architecture boundaries. The [ticket backlog](docs/tickets.csv) is the machine-readable source for ticket scope, dependencies and acceptance criteria. This revision has **35 replacement tickets and 105 acceptance criteria**. These are new counts, unrelated to the lost 26-ticket/78-criterion backlog.

## Delivery sequence

| Milestone                     | Goal                                                                                                              | Tickets    | Exit evidence                                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------ |
| M1 — Foundation and isolation | One local project, deliberate architecture, independent sign-in and protected data                                | LW-001–006 | Clean checks; identity, tenant/matter boundary and audit tests                       |
| M2 — Attorney workflow        | Matters, inline edits, tasks, internal calendar, original updates and daily home                                  | LW-007–013 | A fictional attorney completes a work-to-update flow without spreadsheets            |
| M3 — Department visibility    | Search, secure source documents, counsel/spend, optional calendars, reports and configuration                     | LW-014–020 | Permission-aware source-to-report flow; authorized calendar integration verification |
| M4 — MVP readiness            | Security, retention/holds, recovery/residency design and PWA                                                      | LW-021–025 | All P0 criteria evidenced; controlled-pilot decision remains separate                |
| M5 — Expansion                | Reviewable AI, voice dictation/commands, email, preparation, dockets, collaboration, Outlook add-in and extension | LW-026–033 | Each optional feature independently reviewed and tested                              |
| M6 — Future                   | Native mobile and advanced analytics/automation                                                                   | LW-034–035 | Validated use cases and scoped proposals before implementation                       |

Milestones are dependency gates, not calendar promises. No delivery dates or staffing assumptions are invented. Before starting a broad ticket, split it into small implementation slices while preserving its parent acceptance criteria and updating explicit dependencies. Integration catalogs and future native work are planned scope, not MVP release claims.

## First useful product slice

Complete LW-001–013 in dependency order: an independent fictional user signs in, sees only permitted matters, creates a matter, edits status/next action in the list, adds a task/calendar event and original narrative, then sees the attention/change on Home. Prove isolation alongside the workflow. AI, email ingestion and court feeds are not prerequisites for that slice.

## Immediate next ticket: LW-002

LW-001 is Done: the app and docs now belong to the parent canonical Git root, preserving history/origin and the original README. A clean Node 24 install and the complete formatting/lint/type/build/HTTP smoke sequence passed. CI configuration is prepared locally; no hosted run, commit or publication is claimed. See DEVELOPMENT_STATUS.md for criterion-level evidence.

LW-002 is Ready. Evaluate Prisma versus Drizzle for PostgreSQL and WorkOS/Auth0 plus a viable independent-account path against the specified requirements, then record the selected development approach and threat model. Research current capabilities and cost before selecting; do not purchase services or create paid accounts. No provider has been selected by LW-001.

## Ticket execution rules

- At plan creation only LW-001 was Ready. Current states below and in docs/tickets.csv show LW-001 Done and LW-002 Ready; all other tickets remain Planned. Mark Ready when all dependencies are Done. Do not infer completion from scaffolding or documentation.
- Keep one primary implementation ticket in progress. Record the changes, criterion-level evidence and remaining gaps in DEVELOPMENT_STATUS.md. A failed or untested criterion stays open.
- Done means all three acceptance criteria have relevant evidence, security/access tests pass where applicable, documentation is current, and no required external integration is represented by mocks alone.
- Preserve narrative, structured facts and executive reporting as separate linked layers. A suggested deadline, amount, owner, risk, association or closure is not an approved change.
- Use fictional data. Feature flags and disabled/empty states must reflect actual capability. No confidential matter content in logs, public screens or unprotected caches.
- The user authorized ticket branch commits/pushes and pull-request merges into main on December 12, 2026. Use one codex/lw-NNN-description branch per ticket; run relevant local checks, push the branch, open a PR and merge after required CI passes. Do not push feature changes directly to main. External deployment, purchases and paid accounts still require explicit approval. Local work and the authorized GitHub workflow need no recurring permission question.
- If the lost files are recovered later, archive them as historical source, compare requirements and record a mapping to LW IDs. Do not silently replace or renumber the replacement backlog.

## Backlog index

Full goals and criterion-level scope live in docs/tickets.csv. Dependencies below must all be Done before a ticket is Ready.

| ID     | Priority | Ticket                                       | Depends on                                                                                                                                                                                     | Status  |
| ------ | -------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| LW-001 | P0       | Canonical local project and quality baseline | —                                                                                                                                                                                              | Done    |
| LW-002 | P0       | Architecture decisions and threat model      | LW-001                                                                                                                                                                                         | Ready   |
| LW-003 | P0       | PostgreSQL tenant and membership foundation  | LW-002                                                                                                                                                                                         | Planned |
| LW-004 | P0       | Independent sign-in and MFA                  | LW-002, LW-003                                                                                                                                                                                 | Planned |
| LW-005 | P0       | Matter authorization and ethical walls       | LW-003, LW-004                                                                                                                                                                                 | Planned |
| LW-006 | P0       | Audit events and safe diagnostics            | LW-005                                                                                                                                                                                         | Planned |
| LW-007 | P0       | Accessible application shell                 | LW-001, LW-004, LW-005                                                                                                                                                                         | Planned |
| LW-008 | P0       | Matter domain and service layer              | LW-003, LW-005, LW-006                                                                                                                                                                         | Planned |
| LW-009 | P0       | Spreadsheet-style matter workspace           | LW-007, LW-008                                                                                                                                                                                 | Planned |
| LW-010 | P0       | Tasks and deadlines                          | LW-008, LW-009                                                                                                                                                                                 | Planned |
| LW-011 | P0       | Independent calendar                         | LW-005, LW-007, LW-008                                                                                                                                                                         | Planned |
| LW-012 | P0       | Attorney-authored updates and activity       | LW-006, LW-008, LW-009                                                                                                                                                                         | Planned |
| LW-013 | P0       | Attorney home dashboard                      | LW-009, LW-010, LW-011, LW-012                                                                                                                                                                 | Planned |
| LW-014 | P0       | Permission-aware global search               | LW-005, LW-009, LW-012                                                                                                                                                                         | Planned |
| LW-015 | P0       | Secure documents and source references       | LW-005, LW-006, LW-008                                                                                                                                                                         | Planned |
| LW-016 | P0       | Outside counsel and financial records        | LW-005, LW-006, LW-008                                                                                                                                                                         | Planned |
| LW-017 | P0       | Optional Microsoft calendar adapter          | LW-002, LW-004, LW-006, LW-011                                                                                                                                                                 | Planned |
| LW-018 | P0       | Optional Google calendar adapter             | LW-002, LW-004, LW-006, LW-011                                                                                                                                                                 | Planned |
| LW-019 | P0       | Source-linked leadership reporting           | LW-012, LW-014, LW-016                                                                                                                                                                         | Planned |
| LW-020 | P0       | Administration, intake and custom fields     | LW-005, LW-006, LW-008, LW-009                                                                                                                                                                 | Planned |
| LW-021 | P0       | Security and identity hardening              | LW-004, LW-005, LW-006, LW-015, LW-017, LW-018, LW-020                                                                                                                                         | Planned |
| LW-022 | P0       | Retention, legal holds and export            | LW-006, LW-012, LW-015, LW-020                                                                                                                                                                 | Planned |
| LW-023 | P0       | Operational readiness and residency design   | LW-002, LW-003, LW-006, LW-015, LW-021, LW-022                                                                                                                                                 | Planned |
| LW-024 | P0       | Installable PWA and device support           | LW-007, LW-013, LW-021                                                                                                                                                                         | Planned |
| LW-025 | P0       | MVP acceptance and pilot gate                | LW-001, LW-002, LW-003, LW-004, LW-005, LW-006, LW-007, LW-008, LW-009, LW-010, LW-011, LW-012, LW-013, LW-014, LW-015, LW-016, LW-017, LW-018, LW-019, LW-020, LW-021, LW-022, LW-023, LW-024 | Planned |
| LW-026 | P1       | Reviewable AI update proposals               | LW-012, LW-019, LW-021, LW-025                                                                                                                                                                 | Planned |
| LW-027 | P1       | Voice dictation and reviewable commands      | LW-012, LW-021, LW-025, LW-026                                                                                                                                                                 | Planned |
| LW-028 | P1       | Email association and work capture           | LW-015, LW-021, LW-025                                                                                                                                                                         | Planned |
| LW-029 | P1       | Meeting preparation                          | LW-011, LW-012, LW-019, LW-025                                                                                                                                                                 | Planned |
| LW-030 | P1       | Court docket monitoring                      | LW-008, LW-012, LW-021, LW-025                                                                                                                                                                 | Planned |
| LW-031 | P1       | Collaboration and document adapter expansion | LW-015, LW-021, LW-025                                                                                                                                                                         | Planned |
| LW-032 | P1       | Optional Outlook add-in                      | LW-009, LW-012, LW-015, LW-028                                                                                                                                                                 | Planned |
| LW-033 | P1       | Browser extension and integration catalog    | LW-021, LW-025, LW-028, LW-031                                                                                                                                                                 | Planned |
| LW-034 | P2       | Native mobile evaluation                     | LW-024, LW-025                                                                                                                                                                                 | Planned |
| LW-035 | P2       | Advanced analytics and automation            | LW-019, LW-021, LW-025, LW-026                                                                                                                                                                 | Planned |

## Open decisions and assumptions

- All originally listed matter types are planned. The supplied conversation does not establish which types the real department tracked in Excel; begin with fictional litigation, employment and general-request examples, validate with the user during workflow design, and keep the type model configurable.
- ORM, authentication provider, local database provisioning, production storage/hosting and AI provider are undecided. The next architecture ticket must evaluate current capabilities and pricing rather than relying on this plan as product/vendor research.
- Initial financial functionality records counsel, budgets, exposure and spend; it does not process payments or replace an accounts-payable system.
- No automatic legal deadline calculation, unsupported legal conclusion or privileged-content guarantee is promised. Source attribution, permissions and human confirmation are concrete product requirements.
- Customer onboarding, a pilot and production launch need separate decisions after evidence; planning their controls does not establish readiness or certification.

## Scope amendment — December 12, 2026: voice-driven changes

The user approved expanding LW-027 beyond narrative dictation to matter field changes, task creation/assignment and calendar creation/editing. Keep the ticket in P1 and Planned; it now also depends on LW-026 so structured voice proposals reuse review and confirmation controls. Counts remain 35 tickets and 105 criteria; no implementation or ticket completion is implied.

Example: while viewing a matter, say “Move this matter to discovery, change the next action to follow up with outside counsel, and assign that task to Sarah for next Friday.” Show the selected matter, editable transcript, proposed stage/next action, assignee and exact due date/timezone. Ask which Sarah or which date when ambiguous. Save only after explicit confirmation, with current authorization/version checks, attributable results and clear handling of partial failure. No raw audio is retained by default; typed workflows remain available.
