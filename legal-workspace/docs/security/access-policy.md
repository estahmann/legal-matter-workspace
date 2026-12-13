# Access policy — user decisions, December 12, 2026

Design specification for LW-002/005/016/020. LW-004 implements and tests the sections on two-step verification reset and keeping people informed ([ADR-003](../decisions/003-identity-mapping-and-sign-in.md)); everything else is not yet implemented. Supersedes the initial blanket statement that administrative roles never confer matter access. All grants and exceptions below are confined to one organization/tenant; no customer administrator can access another tenant.

## Roles and defaults

| Role                       | Default matter access                                                                         | Billing                                                                                       | Administration                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Attorney                   | Owned/assigned matters and explicit grants                                                    | As separately authorized for their workflow                                                   | May grant/restrict access to matters they are authorized to control |
| Paralegal                  | Only matters assigned to them with an attorney; no department-wide default                    | No billing access from matter assignment; requires an explicit billing assignment             | No user/role administration by default                              |
| Legal administrative staff | Assigned matters/tasks/documents within their delegated scope                                 | Only with an explicit billing grant                                                           | No department-wide default                                          |
| Legal Administrator        | All tenant matters and related documents/reports by default, subject to attorney restrictions | Standing invoice-processing and counsel-handoff access, including the limited exception below | Users, roles, department settings and operational workflows         |
| Leadership                 | Explicitly authorized matters/report scope                                                    | Only authorized report or financial scope                                                     | No implicit configuration rights                                    |

A person may hold multiple explicitly granted roles. A paralegal is not silently upgraded to Legal Administrator.

Legal Administrator is a system role, not a job title (user decision, December 12, 2026). A department that has no Legal Administrator chooses the person who will manage the system, and that person receives the Legal Administrator role. The system manager is not an attorney, unless the department is a single person who is an attorney (user decision, December 12, 2026). The purpose is to keep the workspace running smoothly without administrative work falling on attorneys, in line with the product principle of asking attorneys to do less, and to let the system keep the Legal Administrator up to date without manual follow-up (see Keeping people informed below); it is a workload rule, not a security control. Accordingly, only the operator-issued first invitation, into a department with no members, may combine Legal Administrator and Attorney. When such a department grows, the attorney keeps both roles and sees a standing notice to name a non-attorney system manager; when a non-attorney Legal Administrator accepts an invitation, the attorney's Legal Administrator role ends automatically and the handover is recorded. The first Legal Administrator of a department is invited by an operator-issued invitation that must include the Legal Administrator role. Everyone else is invited by a Legal Administrator in the workspace, and one invitation may grant several roles, but never Legal Administrator together with Attorney. Broader matter or billing grants may be assigned by an authorized controlling attorney or the Legal Administrator, with scope, issuer, effective period/revocation and audit history. Staff cannot grant themselves expanded access.

## Matter restrictions and precedence

The responsible attorney or an attorney delegated control of a matter can explicitly exclude a user or permitted group from that matter. Exclusion overrides ordinary assignments, broad portfolio grants and the Legal Administrator's default matter visibility. The administrator cannot remove their own exclusion by changing roles, reassigning the matter, granting themselves another scope or impersonating an attorney. Transferring ownership does not erase restrictions. Changes to an exclusion require an authorized non-excluded controlling attorney and an audit event.

Restrictions propagate to protected narratives, documents, search/snippets/counts, notifications, exports, reports and jobs. Where the administrator retains billing/handoff access below, apply a distinct minimal projection; do not return a full matter object to the client and hide fields with CSS.

Authorization order:

1. Verify authenticated user, required MFA assurance and active tenant membership. Reject mismatched tenant references.
2. Determine action-specific role capability and resource scope. Matter membership and billing assignment are distinct grants.
3. Apply attorney exclusions to ordinary matter actions, even for a Legal Administrator.
4. For a Legal Administrator performing an expressly allowed billing/handoff action, allow only the defined operational projection despite an ordinary matter exclusion. This does not authorize access to the remaining matter content or changes to the exclusion.
5. Validate versions, lifecycle/hold restrictions and ownership constraints; save with audit attribution or deny. A denied ordinary read reveals no content beyond an independently authorized operational projection.

## Billing and in-house/outside-counsel handoffs

Each matter always retains a responsible in-house attorney. Each invoice and counsel handoff has an explicit responsible attorney linked within the same tenant. Outside counsel involvement does not silently remove that accountability. A handoff records direction, from/to counsel, responsible attorney, effective date, status/acceptance and history; moving work back in-house follows the same controls.

The Legal Administrator can always process invoices and manage these handoffs within their tenant without being the matter's assigned attorney. This is the user's explicit operational exception to ordinary matter exclusion. Expose only necessary matter/billing reference, responsible attorney, counsel, invoice details/status and handoff fields through the operational view. Restricted legal narratives, unrelated documents and ordinary full-matter/report views remain excluded. Invoice artifacts needed for processing are part of the billing scope; do not use that exception to serve all matter attachments. Invoice descriptions can themselves be sensitive, so this is deliberate authorized access, not an assertion that financial records are non-confidential.

A paralegal assigned to a matter receives no automatic invoice, financial, billing-report or handoff-operation access. Billing is a separate capability granted explicitly by an authorized attorney or the Legal Administrator for named matters or an expressly defined portfolio. Revoking billing leaves the user's ordinary matter assignment intact; removing matter assignment does not silently preserve ordinary matter access through billing. An explicit broader billing-only grant may remain only within its recorded scope and must not expose unrelated narratives/documents. Attorney exclusions still override paralegal grants; the standing restricted-matter operational exception belongs only to the Legal Administrator.

## Two-step verification reset — user decision, December 12, 2026

When a person has lost both their authenticator and their recovery codes, a Legal Administrator may reset that person's two-step verification. LW-004 implements and tests these conditions:

- A Legal Administrator can never reset their own two-step verification. A locked-out Legal Administrator needs another Legal Administrator in the same tenant or, failing that, the documented operator procedure: `npm run auth:reset-two-step` (README.md "Local sign-in"), run as the owner role after the operator confirms the person's identity out of band, and audited and notified like an in-app reset. It is local-development tooling until LW-023 provides deployed operator access.
- Two-step verification belongs to the person's single global identity, so a reset affects every tenant they belong to. A Legal Administrator may therefore reset it only for a person whose active memberships are all in the administrator's own tenant. Anyone else, such as a consultant who is a member of two departments, uses the operator procedure. This boundary is a design default that keeps one tenant's administrator from lowering assurance in another tenant.
- A reset removes the person's authenticator and recovery codes and ends all their sessions. It does not change their password, roles, memberships or matter grants, and it never shows the administrator a password, secret, code or sign-in link.
- The person must sign in with their own password and set up a new authenticator before reaching any protected data.
- Each reset is audited (actor, person, tenant and time), and the person is notified at their account email.

## Keeping people informed — user direction, December 12, 2026

The system, not a person, tells the Legal Administrator and the person concerned about changes to access, so nobody has to write follow-up messages. Design applied in LW-004:

| Event                                              | Who is emailed                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Someone accepts an invitation                      | The department's Legal Administrators, with the new member's name and roles           |
| A non-attorney Legal Administrator joins           | The attorney whose Legal Administrator role ended, naming the new Legal Administrator |
| A Legal Administrator revokes someone's access     | The department's other Legal Administrators; not the person whose access ended        |
| A Legal Administrator resets two-step verification | The person concerned and the department's other Legal Administrators                  |
| An operator resets two-step verification           | The person concerned, once, and the Legal Administrators of each of their departments |
| A person changes or resets their password          | That person                                                                           |
| A person turns on two-step verification            | That person                                                                           |
| A person gets new recovery codes                   | That person                                                                           |

The person whose access was revoked is not emailed, because ending access can be an employment or security matter the department handles itself. Invitation status (pending, expired, accepted or revoked) and recent access activity are shown to Legal Administrators on the **People** page instead of by email. Notices contain names, roles and the department name only: never passwords, codes, links that grant access, or matter information. Notices are queued in the same database transaction as the event they describe; delivery is retried, and a scheduled sender is a follow-up for the first background-job infrastructure.

## Contracts area, business viewers and external signers — user decisions, December 12, 2026

Contracts (customer, vendor and outside counsel retainer agreements, with their addenda and amendments) are confidential tenant records governed like matters. Every contract retains a responsible in-house attorney. Tickets LW-036–041.

| Principal                                  | Contracts area access                                                                                                                                                                                                                                                                                                                                                                  | Never sees                                                                                                |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Legal roles                                | Design default extending the matter rules: the Legal Administrator sees all tenant contracts unless an attorney restricts one; attorneys, paralegals and legal administrative staff see contracts they own, are assigned to or that link to their assigned matters, plus explicit grants; leadership sees explicitly authorized contract reports. Confirm with the user during LW-036. | Other tenants                                                                                             |
| Customer contract viewer (e.g., Sales)     | Read-only executed customer contracts, key terms, dates, value and status within the scope the Legal Administrator grants (all customer contracts or named business units)                                                                                                                                                                                                             | Matters, narratives, vendor contracts, retainers, filed correspondence, negotiation drafts, legal notes   |
| Vendor contract viewer (e.g., Procurement) | The same, for vendor contracts                                                                                                                                                                                                                                                                                                                                                         | Matters, narratives, customer contracts, retainers, filed correspondence, negotiation drafts, legal notes |
| Contract requester                         | Submit contract requests and see the status of their own requests                                                                                                                                                                                                                                                                                                                      | The contract databases and other requests                                                                 |
| External signer                            | Only their own signing package, through a single-use, expiring, recipient-bound link with a one-time code; not a workspace user                                                                                                                                                                                                                                                        | Everything else                                                                                           |

- Business viewer and requester roles are granted and revoked by the Legal Administrator, recorded with issuer and history, and never confer matter access. Business users sign in with the same independent accounts and MFA as legal staff.
- Attorney restrictions on a contract override business viewer grants, as exclusions do for matters.
- Outside counsel retainers are legal-only. The Legal Administrator's billing/handoff exception applies to retainer invoicing as it does to other invoices.
- Filed correspondence inherits the record's legal permissions and is not shown to business viewers.
- Only the Legal Administrator configures a customer-selected e-signature provider. Its credentials are stored server-side per tenant and are never displayed after entry.

## Required verification

LW-005: two tenants; assigned/unassigned paralegals; explicit broadened grants; Legal Administrator default access; attorney exclusion winning across ordinary surfaces; inability to self-remove exclusion; revocation and multi-role behavior. Use direct API calls as well as UI checks.

LW-016: missing/cross-tenant responsible attorneys rejected for matters/invoices/handoffs; paralegal matter-only assignment denied billing; explicit billing assignment allows only its scope; revocation works independently; a restricted-matter Legal Administrator can process an invoice/handoff but cannot fetch the full matter or unrelated attachments. Test protected financial fields against ordinary matter/search/report serializers.

LW-019/020/021: permission-scoped reports/exports and role administration cannot restore restricted matter access; authentication recovery never changes roles/grants or becomes an impersonation path. LW-006 audits grants, exclusions, billing assignments and handoffs without logging confidential content.

LW-036/037/038: Sales and Procurement viewers are limited to their own area; wrong-area, restricted, revoked and cross-tenant requests are denied; requesters see only their own requests; reports and exports never restore a denied contract. LW-039: external signing links resist replay, expiry bypass and wrong-recipient use. LW-040: filed correspondence follows record permissions and is excluded for business viewers. LW-041: imports cannot bypass authorization or cross tenants.
