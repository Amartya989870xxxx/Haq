// Every claim about a problem: what was said, who read it that way, how the problem was chosen, and
// whether it may be used. It is worked out from the messages on every request and never taken from the
// page, so the same conversation always gives the same claims.
import type { Case, Source, Update } from "./case.ts";

//   reported   the person's own words say it, and code can read them
//   inferred   only Sarvam reads the words that way. Kept, and said back, but nothing rests on it
//   pending    it would matter, and the words do not settle it: Haq asks
//   confirmed  the person said yes, or answered Haq's question about it
//   corrected  a later message put another value, or another figure, in its place. A field never has two that stand
//   withdrawn  the person said no to it, took it back, or said that it belongs to another problem
export type Status = "reported" | "inferred" | "pending" | "confirmed" | "corrected" | "withdrawn";
export type Reader = "code" | "both" | "sarvam" | "person";

// How the problem was chosen. Sarvam's own number is never one of them.
//   report     the message is what the problem began with
//   name       it names that problem: its airline, a place, the flight number, the train
//   answer     it answers a question of Haq's about that problem
//   choice     the person picked it from Haq's list
//   all        "both", "all three"
//   moved      the person said that an earlier message belongs there
//   only       no other problem has ever been told in this conversation, and nothing in the words points elsewhere
//   context    a request or a detail that changes nothing that matters, for the problem being discussed
//   earlier    kept by a version of Haq that did not write it down
export const EVIDENCE = ["report", "name", "answer", "choice", "all", "moved", "only", "context"] as const;
export type Evidence = { by: (typeof EVIDENCE)[number] | "earlier"; quote: string | null };

export type Claim = {
  id: string; // the message and the field: the same each time
  field: string;
  value: unknown;
  previous: unknown;
  status: Status;
  reader: Reader;
  minutes?: [number, number]; // for a time: what it comes to. Two times that the rule treats alike are still two times
  source: Source; // the message, the words in it, and where they stand
  evidence: Evidence;
  how: Source | null; // for a confirmed or withdrawn one: what Haq had asked about
  replacedBy?: string;
};

// What decides a right, a step or the end of a problem.
const MATTERS = new Set(["cancelled", "event", "extraordinary", "accepted", "complained", "outcome", "refund", "compensation", "remaining", "resolved", "case"]);
export const matters = (field: string) => MATTERS.has(field);

const READER: Record<Update["basis"], Reader> = { stated: "code", extracted: "both", confirmed: "person", inferred: "sarvam", unclear: "code" };
function statusOf({ why, basis, byModel }: Update): Status {
  if (why === "pending") return "pending";
  if (why === "denied") return "withdrawn";
  if (why === "confirmed" || why === "answered" || basis === "confirmed") return "confirmed";
  return byModel || basis === "inferred" ? "inferred" : "reported";
}

export function claimsOf({ id, trail, evidence }: Pick<Case, "id" | "trail" | "evidence">): Claim[] {
  const claims: Claim[] = [];
  const count = new Map<string, number>();
  for (const update of trail) {
    const { field, from, to, source, about = null } = update;
    const key = `${id}:${source.entry}:${field}`;
    const n = (count.get(key) ?? 0) + 1;
    count.set(key, n);
    // Nothing in its place: what stood there does not stand any more, and no new value does.
    const status = (update.why === "moved" && from === id) || (to === null && update.why !== "pending") ? "withdrawn" : statusOf(update);
    const claim: Claim = { id: n === 1 ? key : `${key}:${n}`, field, value: to, previous: from, status, reader: update.byModel ? "sarvam" : READER[update.basis], ...(update.minutes && { minutes: update.minutes }), source, evidence: evidence[source.entry] ?? { by: "earlier", quote: null }, how: about };
    // A question that has been answered is no longer open, and an old value no longer stands.
    for (const earlier of claims) {
      if (earlier.field !== field || earlier.status === "withdrawn" || earlier.status === "corrected") continue;
      // A question that waits for its turn is not answered by another one about something else.
      if (earlier.status === "pending" && (status === "pending" || (about !== null && about.entry === earlier.source.entry && about.quote !== earlier.source.quote))) continue;
      if (earlier.status === "pending" || (status !== "pending" && update.why !== "denied")) {
        earlier.status = earlier.status === "pending" && status === "withdrawn" ? "withdrawn" : "corrected";
        earlier.replacedBy = claim.id;
      }
    }
    claims.push(claim);
  }
  return claims;
}

// The claim a field stands on now. null when nothing stands.
export const standing = (claims: Claim[], field: string) => claims.findLast((one) => one.field === field && (one.status === "reported" || one.status === "inferred" || one.status === "confirmed")) ?? null;

// Whether guidance may rest on it. What matters needs the person's own words or their answer, never
// Sarvam's reading alone. "Tell me if that is wrong", left without an answer, confirms nothing.
export const isUsable = (claim: Claim | null) => claim !== null && (claim.status === "confirmed" || claim.status === "reported" || (claim.status === "inferred" && !matters(claim.field)));
