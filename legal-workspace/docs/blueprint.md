# Legal Workspaces — replacement product blueprint R1

Source: user-supplied application requirements and Outlook/adoption conversation. Created December 12, 2026 after the user authorized a replacement plan. This document is newly authored; it is not recovered Version 2 material. See ../DEVELOPMENT_PLAN.md and tickets.csv.

## Product thesis and users

Capture more information while asking attorneys to do less. Minimize extra administration by capturing work and preserving the attorney's voice. Treat zero additional administrative work as a design aspiration measured through workflow effort, not a promise to eliminate review or permission checks.

Three interfaces share one permission-controlled system:

1. Attorney web/PWA workspace: daily home, work context, quick actions and independent calendar.
2. Spreadsheet-style workspace: attorney and legal-operations inline editing, filtering, saved views, bulk actions and detail panels with little navigation.
3. Leadership reporting: workload, exposure, spend, missing information, developments and decisions with as-of dates and supporting sources.

An optional Outlook add-in extends the same services into email. Gmail and other integrations are optional adapters. The earlier Outlook-first idea informs capture and adoption; it does not override the later independent-platform requirement. An unavailable provider never blocks core matters, authentication or internal calendar.

## Interaction principles

Answer: what needs attention, what meetings are today, what deadlines are near, what changed, what am I waiting on, and what decision do I owe? Avoid a home screen dominated by charts. Use neutral colors, refined accents, whitespace, readable typography and subtle borders; minimize decorative cards and animation. Support keyboard use, inline validation, visible save state and responsive layouts. Never use color as the only status signal. LW-042 turns these principles into a shared design foundation and prototypes that later screens build on.

Navigation: Home, My Matters, All Matters, Calendar, Tasks, Legal Intake, Documents, Outside Counsel, Financials, Reports, AI Assistant, Integrations, Administration, Settings. Planned modules are labeled and do not pretend to work. Add navigation as implemented flows become available.

## Core matter model

Configurable matter types include litigation, employment, internal investigations, contracts, regulatory, intellectual property, corporate governance, compliance and general legal requests. Support matter ID/name/description, responsible attorney, supporting personnel, unit, priority, status, procedural stage, risk, financial exposure/currency, outside counsel, dates, next action, documents, comments/updates, activity, custom fields and confidentiality restrictions. Procedural progress, urgency and risk remain distinct.

Every protected record carries tenant scope and, where applicable, a matter access boundary. Related users and entities cannot cross tenants by ID substitution. Roles alone do not bypass matter restrictions or ethical walls. Leadership visibility is permission-scoped, including totals, exports and missing-information indicators.

## Three information layers

1. Original attorney narrative: authored wording, original source, author/time and preserved revisions.
2. Structured matter information: explicit facts and fields linked to their supporting sources.
3. Executive reporting: attorney-approved wording and attributable calculations, clearly separated from inference.

AI may propose changes only after tenant opt-in and processing controls. Show supporting text, before/after values and uncertainty. Authorized users confirm consequential changes before commit; rejecting a proposal changes nothing. Missing information stays missing. Never invent facts, legal conclusions or verified court deadlines.

## Work capture and review

| Existing work          | Optional suggested capture                    | Review requirement                                       |
| ---------------------- | --------------------------------------------- | -------------------------------------------------------- |
| New legal request      | Intake item or matter                         | Confirm scope, owner and confidentiality                 |
| Outside-counsel email  | Matter correspondence and source              | Confirm ambiguous associations and ingestion scope       |
| Received document      | Document and proposed category                | Confirm destination; secure retrieval and source version |
| Discussed deadline     | Candidate task or calendar entry              | Attorney confirms date, timezone and legal significance  |
| Litigation development | Narrative/timeline event and candidate fields | Preserve original wording; approve structured changes    |
| Invoice                | Invoice metadata and spend association        | Validate matter, currency and duplicates                 |
| Resolved issue         | Proposed closure                              | Authorized attorney confirms                             |

The web app provides these core record/update functions without email or AI. Automatic capture is incremental expansion and does not silently convert inferred content into legal facts.

## Voice-driven changes (LW-027, P1)

Users may dictate original updates and proposed changes to matter fields, tasks and calendar entries while viewing their work. The current matter is visible as the proposed destination; commands spanning another matter or event require a resolved target. Show an editable transcript and field-by-field before/after review before saving. Resolve spoken relative dates to explicit dates with timezone and distinguish legal deadlines from ordinary meetings/tasks. Ask about ambiguous names, dates and events rather than selecting silently.

Reuse LW-026 review controls and the same server-side authorization/validation services as typed edits. Confirmation is required before any mutation, with permission/version rechecks at commit and source-linked audit attribution under matter access rules. Canceling or rejecting a command makes no changes. Multi-action errors must identify exactly what saved and avoid duplicate replay. Microphone access is explicit, recording state visible, processing/retention disclosed, raw audio not retained by default, and typed controls remain available when recording or AI processing is disabled or unavailable.

## Integrations and boundaries

MVP: independent internal calendar plus optional Microsoft and Google calendar adapters. E-signature is built in for the MVP (LW-039); a customer may connect a signature provider it selects and pays for, such as DocuSign or Adobe Acrobat Sign, through an optional adapter. Optional account-provider login and enterprise SSO must not remove independent account support. Expansion: Outlook/Gmail, Teams/Slack/Zoom, SharePoint/Drive/Box/Dropbox/iManage/NetDocuments and court-provider evaluation including PACER, CourtListener, UniCourt and Docket Alarm. A provider list is planned scope, not a claim of available APIs, licenses or compatibility.

Adapters need explicit consent, least privilege, server-side secret/token storage, source IDs, idempotency, conflict policy, backoff, health and revocation. Never ingest an entire mailbox implicitly. Notifications, search and executive totals must not leak restricted matter content.

## Security and operations

Plan tenant and matter isolation, server-side authorization, ethical walls, secure sessions/MFA/recovery, encryption in transit/at rest, append-only audit events, safe diagnostics, configurable retention, legal holds, permission-scoped export, backup/restore and regional data-flow documentation. Exclude confidential data from public pages and logs. Secrets use server environment configuration, never hardcoded/client-exposed credentials. AI processing is opt-in with explicit destination and retention controls. SOC 2 readiness means tracked controls and evidence; no certification is asserted.

No confidential or real client information is allowed during development. A working localhost foundation has no production security approval. No external deployment, publication, paid account or purchase is authorized by this blueprint.

## Platform strategy and release scope

Browser-first on Windows, macOS and ChromeOS, with responsive tablet/mobile views and an installable desktop PWA where supported. Computer-login startup is optional and user-configured; no universal startup mechanism is assumed. Native apps are P2. Confidential offline caching is disabled by default until separately designed and validated.

P0 covers foundation, independent auth/MFA and SSO path, data isolation, home, matters, tasks/deadlines, calendar and its two optional adapters, original updates, basic documents/counsel/financial inputs for reporting, configuration/intake, reporting, the Contracts area (repositories, request intake and templates, renewals and reporting, built-in e-signature), matter and contract correspondence, data migration, PWA and security/operational controls. P1 adds AI, voice, automated email capture, meeting preparation, dockets, collaboration, Outlook add-in, extension and integration catalog. P2 evaluates native apps, advanced analytics and automation.

## Acceptance and evidence

The ticket CSV defines 42 tickets (35 at creation, LW-036–041 from the December 12, 2026 contracts amendment and LW-042 from the design amendment) with three numbered criteria each. Record evidence by LW-ID and criterion, not by subjective completion estimates. Usability checks compare representative attorney tasks with a spreadsheet baseline; choose numeric targets before testing. Security tests include same-tenant ethical-wall exclusions, cross-tenant requests and revocation. Source-to-report traceability and provider-outage resilience are release requirements. Mock contracts support local development but do not establish live provider success.

## LW-002 design decisions and role amendments

The [data ADR](decisions/001-postgresql-orm.md), [identity ADR](decisions/002-identity.md), [access policy](security/access-policy.md) and [threat model](security/threat-model.md) now refine this blueprint. All roles use independent invite-based login with MFA. Legal Administrator defaults to all tenant matters unless an authorized attorney excludes them, while standing invoice-processing/counsel-handoff access remains through a minimal operational view. Paralegals see assigned attorney-linked matters unless explicitly granted broader access and need a separate billing assignment. Matters, invoices and handoffs retain a responsible in-house attorney. Ordinary matter restrictions do not disappear during handoff. No runtime control is established by these documents.

## Contracts area, e-signature and migration — amendment, December 12, 2026

User-approved MVP scope, tracked as LW-036–041. A separate Contracts area holds customer and vendor contract databases and outside counsel retainer agreements. It is an area of the same application, sharing the tenant isolation, authorization, document and audit services used for matters.

Flow: a business requester submits a contract request; legal triages it and drafts from an approved template; the draft is reviewed and signed by internal and external parties; the sealed, executed agreement is stored with its key dates; notice, expiry and renewal dates create tasks and calendar reminders; and reports cover renewals, value and spend, status and workload, terms and obligations, and addenda/amendments. Addenda and amendments link to their parent agreement. Nothing is sent, signed, renewed or terminated without an explicit human action.

E-signature is built in. Signing records evidence (consent to electronic records, intent, signer attribution, a tamper-evident seal and an audit certificate) rather than asserting legal conclusions; enforceability statements require qualified legal review. A customer may instead connect a provider it selects and pays for through an adapter.

Correspondence: users explicitly file emails relevant to a matter or contract and send templated emails after previewing them. There is no mailbox-wide sync in the MVP; connected-mailbox work capture remains LW-028.

Migration: a guided import uses the prior system's API where one exists, otherwise mapped CSV files, with validation, dry run, error report and batch undo. Development uses fictional exports; importing real department data requires the LW-025 pilot decision.

Sales and Procurement may receive read-only access to customer or vendor contracts respectively, granted by the Legal Administrator; they never see matters, narratives, retainers or correspondence. Details are in the [access policy](security/access-policy.md).
