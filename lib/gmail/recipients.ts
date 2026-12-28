// Who a Gmail draft is addressed to. The contacts themselves are in lib/register/contacts.ts.
import { contactFor, type Stage } from "../register/contacts.ts";

export const OTHER_AIRLINE = "other";

// The airline's first step, unless the letter is an escalation. null leaves "To" empty, and the
// page says why.
export function recipientFor(airlineId: string, stage: Exclude<Stage, "airsewa"> = "first") {
  return contactFor(airlineId, stage)?.email ?? null;
}
