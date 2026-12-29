// The rules Haq can apply, and who has checked each one. See docs/register.md.
import { SOURCES, type Source, type SourceId } from "./sources.ts";

// A person's name and date, for one version of a rule. Changing the rule means a new version,
// so an old signature stops counting by itself.
export type SignOff = { name: string; role: string; on: string; version: number };

export type Rule = {
  source: SourceId;
  version: number; // of Haq's reading of the source. Raise it when anything about the rule changes.
  paragraphs: Record<string, string>;
  conditions: string[];
  exceptions: string[];
  notCovered: string[]; // known limits of this version
  tests: string[]; // files that check it
  // Three separate facts. None of them implies another, and tests passing implies none of them.
  // The fourth, "official source verified", belongs to the source document.
  interpretationImplemented: { on: string } | null;
  legalReview: SignOff | null; // a qualified person, never an AI
  productionApproval: SignOff | null;
};

export const FLIGHT_CANCELLATION = {
  source: "dgca-car-3-m-iv-r4",
  version: 4,
  paragraphs: { choice: "3.3.1", late: "3.3.2", noContact: "3.3.3", extraordinary: "3.3.4", foreign: "3.6.1" },
  conditions: [
    "A flight within, to or from India, by an Indian or foreign airline (1.1, 1.2)",
    "The airline has cancelled the flight itself (2.8). A delay, denied boarding, a cancelled meal or seat, or a cancellation that may still happen is not one",
    "The cancellation and the flight are both in the period this revision covers. Which of the two dates decides is not said, so Haq asks when they fall on different sides",
    "Told at least two weeks before, or from two weeks to 24 hours before: alternate flight or refund, as acceptable to the passenger (3.3.1)",
    "Told later than that, or missed a connection on the same ticket number: acceptable alternate flight, or compensation plus full refund (3.3.2)",
  ],
  exceptions: [
    "No compensation without adequate contact information at booking (3.3.3)",
    "No compensation for extraordinary circumstances (1.4, 1.5, 3.3.4)",
  ],
  notCovered: [
    "Flights that neither start nor end in India (1.1, 1.2)",
    "The amount a foreign airline pays: its home country's rules or these amounts (3.6.1). Haq names none",
    "The amount when no airline is named, or for one that is not in Haq's own lists. What the person says about it does not change that",
    "What else is due after the passenger accepts an alternate flight. The rule says \"either\" (3.3.2), so Haq claims nothing more",
    "Airport facilities, delays, denied boarding and downgrades (3.2, 3.4, 3.5)",
    "Flights before 15 February 2023. An earlier revision applied, and Haq does not hold it",
  ],
  tests: ["app/api/answer/route.test.mjs", "app/api/answer/follow-up.test.mjs", "app/api/answer/reply.test.mjs", "app/api/answer/flight.test.mjs", "lib/dates.test.mjs", "lib/register/register.test.mjs"],
  interpretationImplemented: { on: "2026-12-28" },
  legalReview: null,
  productionApproval: null,
  // Paragraph 3.3.2, by block time. Each band starts just after the one before it ends.
  compensation: [
    { upToMinutes: 60, rupees: "5,000" },
    { upToMinutes: 120, rupees: "7,500" },
    { upToMinutes: Infinity, rupees: "10,000" },
  ],
  compensationLimit: "or booked one-way basic fare plus airline fuel charge, whichever is less",
} satisfies Rule & Record<string, unknown>;

// Every version of the rule Haq holds, whether or not it may be used yet. A new version needs its
// own wording in answer.ts, so until then compose() will not answer with it.
export const FLIGHT_RULES: Rule[] = [FLIGHT_CANCELLATION];

export type Version = { rule: Rule; from: string; until: string | null }; // first and last day in force
const versionsOf = (rules: Rule[]): Version[] => rules.map((rule) => ({ rule, from: SOURCES[rule.source].effectiveFrom, until: SOURCES[rule.source].effectiveUntil }));

// Which version covers the days something happened on. It never looks at whether a version is
// reviewed, so an unsigned new one is reported as it is and the old one is not used in its place.
//   covers   the whole span is inside one version
//   assumed  no date is known. The version in force today, to be stated as a condition
//   unclear  the span touches more than one version, or time before the first. `starts` is the boundary
//   none     Haq holds no version for that time
export type Choice = { is: "covers" | "assumed"; version: Version } | { is: "unclear" | "none"; starts: string };
export function ruleFor(span: [from: string, to: string] | null, today: string, versions: Version[] = versionsOf(FLIGHT_RULES)): Choice {
  const sorted = versions.toSorted((a, b) => (a.from < b.from ? -1 : 1));
  const [from, to] = span ?? [today, today];
  // A version ends when the next one starts, even if nobody wrote its last day down.
  const inForce = sorted.filter((one, i) => one.from <= to && (one.until === null || one.until >= from) && !(sorted[i + 1] && sorted[i + 1].from <= from));
  const [version] = inForce;
  if (inForce.length === 1 && version.from <= from && (version.until === null || version.until >= to)) return { is: span ? "covers" : "assumed", version };
  const starts = (sorted.find((one) => one.from > from) ?? sorted[0]).from;
  return { is: inForce.length ? "unclear" : "none", starts };
}

export type Status = { sourceVerified: boolean; interpretationImplemented: boolean; legalReviewCompleted: boolean; productionApproved: boolean };

const isDate = (text: string) => /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text));
const isSigned = (signature: SignOff | null, version: number) =>
  !!signature && !!signature.name.trim() && !!signature.role.trim() && isDate(signature.on) && signature.version === version;

export function statusOf(rule: Rule, source: Source = SOURCES[rule.source]): Status {
  return {
    sourceVerified: !!source.verified && isDate(source.verified.on),
    interpretationImplemented: !!rule.interpretationImplemented,
    legalReviewCompleted: isSigned(rule.legalReview, rule.version),
    productionApproved: isSigned(rule.productionApproval, rule.version),
  };
}

// Whether the rule may tell someone what they are owed, here and now. Everything unexpected is
// a no: only `next dev`, or a production build tried out on this same computer, may use a rule
// nobody has signed off. `host` is the address the page was opened at. A real site is never
// localhost, so the setting does nothing there even if VERCEL is hidden from the server.
export function mayAnswer(rule: Rule, env: Record<string, string | undefined> = process.env, host: string | null = null, source?: Source) {
  const status = statusOf(rule, source);
  if (!status.sourceVerified || !status.interpretationImplemented) return false;
  if (status.legalReviewCompleted && status.productionApproved) return true;
  if (env.VERCEL) return false;
  if (env.NODE_ENV === "development") return true;
  return env.HAQ_UNREVIEWED_RULES === "local" && (host === null || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host));
}

// Haq Airline Beta: experimental answers about a cancelled flight, while the rule has no legal review.
// The owner of the site opens it with a setting on the server, and nothing else does. It signs nothing:
// mayAnswer stays closed, every reply is marked, and lib/beta.ts holds back what is not safe enough.
// Once the rule is signed there is no beta. Each other rule would need a decision of its own.
export function mayTryBeta(rule: Rule, env: Record<string, string | undefined> = process.env, source?: Source) {
  const status = statusOf(rule, source);
  if (!status.sourceVerified || !status.interpretationImplemented || (status.legalReviewCompleted && status.productionApproved)) return false;
  return rule.source === FLIGHT_CANCELLATION.source && rule.version === FLIGHT_CANCELLATION.version && env.HAQ_AIRLINE_BETA === "on";
}
