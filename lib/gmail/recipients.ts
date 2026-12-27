// Who a Gmail draft is addressed to. The contacts themselves are in lib/register/contacts.ts.
import { findAirline } from "../register/contacts.ts";

export const OTHER_AIRLINE = "other";

// Only ever the airline's first step. null leaves "To" empty, and the page says why.
export function firstRecipient(airlineId: string) {
  const first = findAirline(airlineId)?.first;
  return first?.by === "email" ? first.email : null;
}
