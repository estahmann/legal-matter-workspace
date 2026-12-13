# Documentation standard

For contributors: developers, reviewers and coding agents. Adopted December 12, 2026 at the user's direction: "we need documentation for everything, including user instructions." It applies to every ticket and to process changes outside tickets.

A ticket is not Done until its pull request contains the documentation it owes. Documentation describes what the same commit actually does. Plans belong in the [development plan](../DEVELOPMENT_PLAN.md) and the [ticket backlog](tickets.csv), not in user instructions.

## What each ticket owes

| Document                    | Owed when the ticket…                                                                                         | Lives in                                                                                            | Written for                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| End-user instructions       | adds or changes anything a person sees or does, including Legal Administrator settings and tasks              | `docs/user-guide/<area>/<task>.md`, linked from each role that performs it in the guide's README.md | The people using the workspace, by role     |
| "What's new" entry          | makes any user-facing change                                                                                  | [docs/user-guide/whats-new.md](user-guide/whats-new.md)                                             | The people using the workspace              |
| Operator runbook            | adds anything to install, start, configure, migrate, reset, back up, restore or rotate                        | legal-workspace/README.md; repository-wide steps in the root README.md                              | Developers and operators running the system |
| Architecture documentation  | adds a module, boundary, data flow or rule that other code must follow                                        | ARCHITECTURE.md                                                                                     | Contributors                                |
| Architecture decision (ADR) | makes a significant choice that is costly to reverse: a library, provider, data mapping or security mechanism | docs/decisions/NNN-short-title.md, numbered in sequence                                             | Contributors and reviewers                  |
| Security documentation      | changes a role, grant, control, data flow, provider or trust boundary                                         | docs/security/access-policy.md and docs/security/threat-model.md                                    | Reviewers                                   |
| Status evidence             | always                                                                                                        | DEVELOPMENT_STATUS.md: criterion-level evidence, checks run and limitations                         | The user and reviewers                      |

If a ticket owes nothing in a row, say so in the pull request checklist with the reason, for example "No user-facing change: database migration only." Leaving a row out silently is not allowed.

"Anything a person sees or does" includes error messages, emails the workspace sends, settings, and changes to what a role can access. A change in behaviour with no new screen, such as a shorter sign-in timeout, still needs the affected page and a "What's new" entry.

## Writing rules for every document

- **Plain language.** Short sentences, active voice and everyday words. Define a legal or technical term the first time you use it.
- **Fictional examples only.** Use the seeded fixtures: the Harborview Manufacturing and Alderbrook Health Systems legal departments, and people such as Avery Quinn and Morgan Ellis with addresses on the reserved .test domain. Never use real clients, matters, people or organizations.
- **No secrets or confidential content.** No passwords, sign-in or invitation links, one-time codes, recovery codes, authenticator secrets, connection strings or tokens, even fictional-looking ones that came from a real run. Write placeholders such as `<invitation link>`. The same applies to screenshots and to the address bar in them.
- **Accessible Markdown.**
  - Link text says where the link goes: write `see [Set up two-step verification](set-up-two-step-verification.md)`, never "click here" or a bare URL in running text.
  - Every image has alt text that describes what it shows and why it matters. The text must still make sense without the image.
  - Never carry meaning by colour or position alone. Name the label: "the **Overdue** status", not "the red one" or "the button on the right".
  - One top-level heading per page, and heading levels in order with none skipped.
  - Use tables only for tabular data, always with a header row. Use numbered lists for steps.
- **Dates and times.** Write dates in full (December 12, 2026) and name the timezone wherever a time matters.
- **Links between repository documents** are relative and must resolve. npm run docs:check enforces this.

## Additional rules for the user guide

The user guide is written for end users, not contributors.

- **Task-based.** One page per task. Start the title with a verb: "Accept an invitation", "Set up two-step verification".
- **By role.** Use the role names exactly as the [access policy](security/access-policy.md) defines them: Attorney, Paralegal, Legal administrative staff, Legal Administrator and Leadership for the legal team; Customer contract viewer, Vendor contract viewer, Contract requester and External signer for the Contracts area. Link each page from every role that performs the task.
- **UI labels quoted exactly, in bold.** Copy each label from the source code with its exact capitalization: Select **Sign in**. Quote messages the screen shows the same way. When a label changes in code, change the guide in the same pull request.
- **Device-neutral wording.** Write "select", not "click". Mention the keyboard route where it isn't obvious.
- **Only what is released.** No ticket IDs, internal names (database roles, libraries, environment variables) or planned features. If people are likely to look for something that doesn't exist yet, you may say plainly that it isn't available, but never promise when.
- **Security guidance belongs in the task.** Tell people what the workspace will never ask them for. For example, it never asks for a recovery code by email. Tell them what to do if something looks wrong.
- **Portable Markdown.** Guide pages link only to other guide pages. Never link to developer documents, GitHub or the local server. End users won't have the repository: the user decided on December 12, 2026 that they read the guide in the application's Help area once signed in, so a link out of the guide would break there. No raw HTML.
- **Screenshots are optional.** If you add one, save it as PNG under `docs/user-guide/images/<area>/`, show fictional data only, add alt text and replace it whenever the screen changes. A stale screenshot is a defect.
- **File names** are lowercase and hyphenated, matching the title: docs/user-guide/account/set-up-two-step-verification.md.

## Page template

Copy this for every task page. Keep every section. If one doesn't apply, write a single sentence saying so, for example "Nothing else changes."

```markdown
# <Verb phrase: what the person does>

## Who this is for

<The roles that can do this task, using the exact role names from the guide's README.>

## Before you begin

- <What the person needs first: an account, a permission, a device or a piece of information.>

## Steps

1. <One action per step. Quote labels exactly, in bold: Select **Sign in**.>
2. <Next action.>

## What happens next

<What the person sees, who is notified and what changes.>

## If something goes wrong

| What you see                        | What to do        |
| ----------------------------------- | ----------------- |
| <Exact message or symptom, in bold> | <What to do next> |

## Related

- [<Title of the related page>](<relative link to another guide page>)
```

## "What's new" page

docs/user-guide/whats-new.md tells end users what changed, newest first. The first user-facing ticket (LW-004) creates it and links it from the guide's README. Every later user-facing ticket adds an entry in the same pull request.

- Head each entry with the date the change merged and a short, plain title.
- Say who it affects, using role names, and what they can now do, in one or two sentences. Link to the task pages.
- No ticket IDs, internal detail or planned work.
- Removed or changed behaviour gets an entry too, and it says what people need to do differently.

```markdown
## December 12, 2026

### <Short title of the change>

**For:** <roles>. <What people can now do, or what changed.> See [<task page title>](<relative link>).
```

## Pull request checklist

Copy this into every pull request description and tick or mark N/A each item. Every N/A needs a reason.

```markdown
### Documentation

- [ ] User instructions: task pages added or updated in docs/user-guide/ for every changed screen, message, email or permission, linked from each role in the guide README — or N/A: <reason>
- [ ] Every bold UI label in the guide matches the code exactly
- [ ] "What's new" entry added — or N/A: no user-facing change
- [ ] README runbook updated for new setup, configuration, scripts or recovery steps — or N/A: <reason>
- [ ] ARCHITECTURE.md and ADRs updated for new boundaries or decisions — or N/A: <reason>
- [ ] docs/security updated for changed roles, controls, data flows or providers — or N/A: <reason>
- [ ] DEVELOPMENT_STATUS.md has criterion-level evidence, checks run and limitations
- [ ] Fictional data only; no secrets, tokens, codes, real names or confidential content, including in screenshots
- [ ] Accessible: descriptive link text, alt text on every image, no meaning carried by colour alone, headings in order
- [ ] Prettier and npm run docs:check pass
```

## Automated checks

npm run docs:check runs as part of npm run check, locally and in CI. It reads every Markdown file Git tracks or would track, except the preserved original-repository README, and fails on:

- a relative link or image whose target file does not exist
- an image with empty alt text
- non-descriptive link text such as "here", "click here", "link" or "read more"
- a link from a user-guide page to anything outside docs/user-guide/

It doesn't check heading anchors, external URLs, plain language, or whether labels match the screen. Reviewers check those using the checklist above.

## Coverage plan

**Planning aid only.** This table maps ticket areas to the guide pages and roles they are expected to owe, so gaps are visible early. [tickets.csv](tickets.csv) governs scope; when a ticket's scope or the access policy changes, the ticket wins and this table is updated. Page titles are working titles. Roles follow the access policy's design defaults, which LW-005 and LW-036 confirm.

| Area (tickets)                                    | Guide pages expected                                                                                                                                                                                        | Roles                                                                                         |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Sign-in and account security (LW-004)             | Written: Accept an invitation; Set up two-step verification; Sign in and sign out; Recover access; Change your password; Get new recovery codes; Switch to another department; the first "What's new" entry | All workspace users                                                                           |
|                                                   | Written: Invite people; See who has access; Withdraw an invitation; Remove someone's access; Reset someone's two-step verification; Hand over the Legal Administrator role                                  | Legal Administrator                                                                           |
| Matter access and ethical walls (LW-005)          | Restrict who can see a matter; Grant broader matter access; Assign billing access; Why you can't see a matter                                                                                               | Attorney, Legal Administrator; all legal roles for the last page                              |
| Audit history (LW-006)                            | View a record's history, where a role may see it                                                                                                                                                            | As the access policy allows                                                                   |
| Application shell (LW-007)                        | Find your way around; Keyboard shortcuts; Get help                                                                                                                                                          | All workspace users                                                                           |
| Matters (LW-008, LW-009)                          | Create a matter; Edit matters in the list; If someone else is editing; Save a view; Update several matters at once                                                                                          | Attorney, Paralegal, Legal administrative staff, Legal Administrator                          |
| Tasks and deadlines (LW-010)                      | Create and assign a task; Track overdue and upcoming work                                                                                                                                                   | Legal roles                                                                                   |
| Calendar (LW-011, LW-017, LW-018)                 | Add an event; Connect a Microsoft calendar; Connect a Google calendar; Disconnect a calendar                                                                                                                | Legal roles                                                                                   |
| Updates and activity (LW-012)                     | Write a matter update; Review earlier versions                                                                                                                                                              | Attorney; others as permitted                                                                 |
| Home (LW-013)                                     | Use your Home page                                                                                                                                                                                          | Legal roles                                                                                   |
| Search (LW-014)                                   | Search the workspace                                                                                                                                                                                        | Legal roles                                                                                   |
| Documents (LW-015)                                | Upload and download documents                                                                                                                                                                               | Legal roles                                                                                   |
| Outside counsel and financials (LW-016)           | Record an invoice; Hand a matter to or from outside counsel                                                                                                                                                 | Attorney, Legal Administrator, Paralegal with a billing assignment                            |
| Reports (LW-019)                                  | Run and export a report                                                                                                                                                                                     | Leadership, Attorney, Legal Administrator                                                     |
| Administration and intake (LW-020)                | Manage members and roles; Configure matter types and fields; Submit and triage a legal request                                                                                                              | Legal Administrator; legal roles for triage                                                   |
| Security hardening (LW-021)                       | Review your signed-in devices; Respond to a security notice                                                                                                                                                 | All workspace users                                                                           |
| Retention, holds and export (LW-022)              | Place or release a legal hold; Export records; Set retention schedules                                                                                                                                      | Legal Administrator, Attorney                                                                 |
| Operations (LW-023)                               | No guide pages; operator runbooks in README.md                                                                                                                                                              | Operators                                                                                     |
| Installable app (LW-024)                          | Install the workspace app; Open it when you sign in to your computer                                                                                                                                        | All workspace users                                                                           |
| Contracts area (LW-036)                           | Find and view contracts; Give business viewers access                                                                                                                                                       | Legal roles, Customer contract viewer, Vendor contract viewer; Legal Administrator for access |
| Contract requests and templates (LW-037)          | Request a contract; Check your request; Draft from a template; Manage templates                                                                                                                             | Contract requester; legal roles                                                               |
| Renewals and contract reports (LW-038)            | Track renewals; Run contract reports                                                                                                                                                                        | Legal roles; Customer contract viewer and Vendor contract viewer within their area            |
| E-signature (LW-039)                              | Send an agreement for signature; Sign as a workspace user; Sign an agreement; Connect a signature provider                                                                                                  | Legal roles; External signer for "Sign an agreement"; Legal Administrator for providers       |
| Correspondence (LW-040)                           | File an email to a matter or contract; Send a templated email                                                                                                                                               | Legal roles                                                                                   |
| Data migration (LW-041)                           | Import data from a spreadsheet; Undo an import                                                                                                                                                              | Legal Administrator                                                                           |
| Pilot gate (LW-025)                               | No new pages; verifies the guide covers every pilot flow and matches the released screens                                                                                                                   | —                                                                                             |
| Expansion (LW-026–LW-033)                         | A task page for each feature when it is released                                                                                                                                                            | As each feature's ticket defines                                                              |
| Native mobile and advanced analytics (LW-034–035) | Pages only if an approved feature ships                                                                                                                                                                     | As defined then                                                                               |
