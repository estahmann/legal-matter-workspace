import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { CancelConfirm, ConfirmStep } from "@/components/ui/confirm-step";
import { AppShell } from "@/components/ui/shells";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatUtc } from "@/lib/auth/emails";
import { INVITATION_LIFETIME_DAYS } from "@/lib/auth/policy";
import { authServices } from "@/lib/auth/server";
import { requireLegalAdministrator } from "@/lib/auth/session";
import { legalRoles } from "@/lib/db/schema";
import { loadPeopleOverview } from "@/lib/identity/admin";
import {
  describeRoles,
  roleDescriptions,
  roleLabels,
} from "@/lib/identity/roles";
import {
  removeAccessAction,
  resetTwoStepAction,
  withdrawInvitationAction,
} from "./actions";
import { describeActivity } from "./activity";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = { title: "People · Legal Workspaces" };

/** The only outcomes this page reports; any other query value is ignored. */
const DONE = {
  "invitation-withdrawn":
    "The invitation was withdrawn. Its link no longer works.",
  "access-removed": "Access removed. They can no longer open this department.",
  "two-step-reset":
    "Two-step verification was reset. They'll set it up again the next time they sign in.",
} as const;

const REFUSED = {
  changed:
    "Nothing was changed, because that person or invitation changed after this page opened. Check the lists below and try again.",
  "not-allowed":
    "That change isn't allowed. Only the department's Legal Administrators can make it.",
  "other-department":
    "Two-step verification can't be reset here, because this person also belongs to another department.",
  "not-confirmed":
    "Confirm who you're speaking to before you reset two-step verification.",
} as const;

function isKeyOf<T extends object>(table: T, value: unknown): value is keyof T {
  return typeof value === "string" && Object.hasOwn(table, value);
}

const section =
  "flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 sm:p-6";
const cell = "border-b border-line px-3 py-3 text-left align-top";

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const workspace = await requireLegalAdministrator();
  const { done, refused } = await searchParams;
  const overview = await loadPeopleOverview(
    authServices().appDb,
    workspace.context,
  );
  const doneMessage = isKeyOf(DONE, done) ? DONE[done] : null;
  const refusedMessage = isKeyOf(REFUSED, refused) ? REFUSED[refused] : null;
  const roleOptions = legalRoles.map((role) => ({
    value: role,
    label: roleLabels[role],
    description: roleDescriptions[role],
  }));

  return (
    <AppShell
      displayName={workspace.session.displayName}
      departmentName={workspace.department.name}
    >
      <div>
        <Link href="/workspace" className="text-sm text-accent underline">
          Back to your workspace
        </Link>
        <h1 className="mt-2 text-3xl font-medium">People</h1>
        <p className="mt-2 text-ink-muted">
          Who can use Legal Workspaces in {workspace.department.name}.
          You&apos;re notified by email when someone joins, and when another
          Legal Administrator changes someone&apos;s access.
        </p>
      </div>

      {doneMessage ? <Alert tone="success" title={doneMessage} /> : null}
      {refusedMessage ? <Alert tone="error" title={refusedMessage} /> : null}

      <section className={section} aria-labelledby="invite-heading">
        <h2
          id="invite-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          Invite someone
        </h2>
        <InviteForm
          roles={roleOptions}
          lifetimeDays={INVITATION_LIFETIME_DAYS}
        />
      </section>

      <section className={section} aria-labelledby="invitations-heading">
        <h2
          id="invitations-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          Invitations
        </h2>
        {overview.invitations.length === 0 ? (
          <p className="text-ink-muted">No open invitations.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className={`${cell} w-[30%] text-ink-muted`}>
                    Person
                  </th>
                  <th scope="col" className={`${cell} w-[24%] text-ink-muted`}>
                    Roles
                  </th>
                  <th scope="col" className={`${cell} w-[22%] text-ink-muted`}>
                    Status
                  </th>
                  <th scope="col" className={`${cell} w-[24%] text-ink-muted`}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {overview.invitations.map((invitation) => (
                  <tr key={invitation.id}>
                    <th scope="row" className={`${cell} font-normal`}>
                      <span className="font-semibold">
                        {invitation.displayName}
                      </span>
                      <span className="block text-ink-muted">
                        {invitation.email}
                      </span>
                    </th>
                    <td className={cell}>{describeRoles(invitation.roles)}</td>
                    <td className={cell}>
                      {invitation.expired ? (
                        <span className="font-semibold text-danger">
                          Expired
                        </span>
                      ) : (
                        <span>Waiting for them</span>
                      )}
                      <span className="block text-ink-muted">
                        {invitation.expired ? "Ended" : "Until"}{" "}
                        {formatUtc(invitation.expiresAt)}
                      </span>
                    </td>
                    <td className={cell}>
                      <ConfirmStep
                        action="Withdraw"
                        title={`Withdraw ${invitation.displayName}'s invitation?`}
                      >
                        <form
                          action={withdrawInvitationAction}
                          className="flex flex-col gap-4"
                        >
                          <input
                            type="hidden"
                            name="invitationId"
                            value={invitation.id}
                          />
                          <p className="text-ink-muted">
                            The link in their email will stop working.
                          </p>
                          <div className="flex flex-wrap gap-3">
                            <SubmitButton
                              variant="danger"
                              icon="bin"
                              pendingLabel="Withdrawing…"
                            >
                              Withdraw invitation
                            </SubmitButton>
                            <CancelConfirm />
                          </div>
                        </form>
                      </ConfirmStep>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-sm text-ink-muted">
          To send someone a fresh link, invite them again. The new invitation
          replaces the old one.
        </p>
      </section>

      <section className={section} aria-labelledby="members-heading">
        <h2
          id="members-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          Members
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className={`${cell} w-[30%] text-ink-muted`}>
                  Person
                </th>
                <th scope="col" className={`${cell} w-[24%] text-ink-muted`}>
                  Roles
                </th>
                <th scope="col" className={`${cell} w-[18%] text-ink-muted`}>
                  Joined
                </th>
                <th scope="col" className={`${cell} w-[28%] text-ink-muted`}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {overview.members.map((member) => {
                const isYou = member.userId === workspace.session.userId;
                return (
                  <tr key={member.userId}>
                    <th scope="row" className={`${cell} font-normal`}>
                      <span className="font-semibold">
                        {member.displayName}
                        {isYou ? " (you)" : ""}
                      </span>
                      <span className="block text-ink-muted">
                        {member.email}
                      </span>
                    </th>
                    <td className={cell}>{describeRoles(member.roles)}</td>
                    <td className={cell}>{formatUtc(member.joinedAt)}</td>
                    <td className={cell}>
                      {isYou ? null : (
                        <div className="flex flex-col gap-3">
                          <ConfirmStep
                            action="Reset two-step verification"
                            title={`Reset ${member.displayName}'s two-step verification?`}
                            icon={null}
                          >
                            <form
                              action={resetTwoStepAction}
                              className="flex flex-col gap-4"
                            >
                              <input
                                type="hidden"
                                name="userId"
                                value={member.userId}
                              />
                              <p className="text-ink-muted">
                                Only for someone who has lost both their
                                authenticator and their recovery codes. Their
                                sessions end, and they set it up again when they
                                next sign in.
                              </p>
                              <label className="flex items-start gap-2">
                                <input
                                  type="checkbox"
                                  name="identityConfirmed"
                                  value="yes"
                                  required
                                  className="mt-0.5 size-4 accent-accent"
                                />
                                I&apos;ve confirmed I&apos;m speaking with{" "}
                                {member.displayName}, for example in person or
                                on a video call.
                              </label>
                              <div className="flex flex-wrap gap-3">
                                <SubmitButton
                                  variant="danger"
                                  pendingLabel="Resetting…"
                                >
                                  Reset two-step verification
                                </SubmitButton>
                                <CancelConfirm />
                              </div>
                            </form>
                          </ConfirmStep>
                          <ConfirmStep
                            action="Remove access"
                            title={`Remove ${member.displayName}'s access?`}
                          >
                            <form
                              action={removeAccessAction}
                              className="flex flex-col gap-4"
                            >
                              <input
                                type="hidden"
                                name="userId"
                                value={member.userId}
                              />
                              <p className="text-ink-muted">
                                {member.displayName} will no longer be able to
                                open this department. Their work stays in Legal
                                Workspaces.
                              </p>
                              <div className="flex flex-wrap gap-3">
                                <SubmitButton
                                  variant="danger"
                                  icon="bin"
                                  pendingLabel="Removing…"
                                >
                                  Remove access
                                </SubmitButton>
                                <CancelConfirm />
                              </div>
                            </form>
                          </ConfirmStep>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={section} aria-labelledby="activity-heading">
        <h2
          id="activity-heading"
          className="text-[22px] leading-[30px] font-medium"
        >
          Recent access activity
        </h2>
        {overview.activity.length === 0 ? (
          <p className="text-ink-muted">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col gap-3 text-sm">
            {overview.activity.map((entry) => (
              <li key={entry.id}>
                {describeActivity(entry)}
                <span className="block text-ink-muted">
                  {formatUtc(entry.occurredAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
