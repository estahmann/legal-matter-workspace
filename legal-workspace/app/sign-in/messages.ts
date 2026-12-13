/**
 * What people are told when a sign-in step does not succeed. The flows in
 * lib/auth/flows.ts already make these outcomes identical for an unknown
 * address and a wrong password; the wording here must not undo that.
 */
export type SignInProblem =
  | "invalid_credentials"
  | "rate_limited"
  | "invalid_code"
  | "locked"
  | "start_again";

export interface Message {
  readonly title: string;
  readonly body: string;
}

export function signInMessage(problem: SignInProblem): Message {
  // TODO(human): return the title and body shown for each problem.
  return { title: "That didn't work.", body: `Please try again (${problem}).` };
}
