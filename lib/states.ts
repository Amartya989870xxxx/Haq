// Where the money, the complaint and the problem itself stand: three tracks that never move each other.
// Pure functions. What a message says is decided before it gets here, see ledger.ts.
import { STAGES, type Stage } from "./register/contacts.ts";

// ---------- Money ----------

//   outstanding  they say that it has not come
//   promised     the airline said that it will come. It has not
//   partial, received (how much is not said), full
//   refused      the airline said that it will not pay it
export type MoneyState = "outstanding" | "promised" | "partial" | "received" | "full" | "refused";
export const hasCome = (state: MoneyState | undefined) => state === "partial" || state === "received" || state === "full";

// The next state, or "same" when this adds nothing, or "conflict" when both cannot be true: then Haq asks.
// `corrects`: the person says that it is a correction, or has said yes to it.
export function nextMoney(now: MoneyState | undefined, said: MoneyState, corrects = false, isRest = false): MoneyState | "same" | "conflict" {
  if (!now || corrects) return now === said ? "same" : said;
  if (now === said) return "same";
  if (hasCome(now)) {
    if (said === "full") return "full"; // the rest came
    if (said === "partial") return now === "received" ? "partial" : isRest ? "same" : "conflict"; // full, and now only a part
    if (said === "outstanding") return now === "partial" || isRest ? "same" : "conflict"; // what is missing is the rest, or nothing had come
    if (said === "refused") return now === "partial" || isRest ? "same" : "conflict"; // it came, and they refused it: not both
    return "same"; // "they paid me", or a word about the rest, takes nothing back
  }
  // It was refused, and it has still not come: that is no news.
  if (said === "outstanding") return now === "refused" || now === "promised" ? "same" : "outstanding";
  return said;
}

// ---------- The complaint ----------

export type Response = "decided" | "offered" | "refused" | "no_reply" | "unsolved";
type Step = { sent: boolean; acknowledged: boolean; response: Response | null };
// One for each step of STAGES: the airline, its nodal officer, its appellate authority, AirSewa.
export type Complaint = { steps: Step[]; isDenied: boolean };
export const noComplaint = (): Complaint => ({ steps: STAGES.map(() => ({ sent: false, acknowledged: false, response: null })), isDenied: false });

// Only these say that a step did not solve it. A receipt, a decision nobody has described, an offer and
// money that came or did not come are none of them.
const FAILS = new Set<Response>(["refused", "no_reply", "unsolved"]);
export const failsStep = (response: Response) => FAILS.has(response);

const change = (it: Complaint, at: number, to: Partial<Step>): Complaint => ({ steps: it.steps.map((step, i) => (i === at ? { ...step, ...to } : step)), isDenied: false });
export const furthestSent = ({ steps }: Complaint) => steps.findLastIndex(({ sent }) => sent);
export const furthestFailed = ({ steps }: Complaint) => steps.findLastIndex(({ sent, response }) => sent && response !== null && FAILS.has(response));
export const wasSent = (it: Complaint) => furthestSent(it) >= 0;

// `at`: the step, or -1 when they did not say which one. Then it is the furthest they have written to.
export const send = (it: Complaint, at = -1): Complaint => change(it, at >= 0 ? at : Math.max(furthestSent(it), 0), { sent: true });
export const acknowledge = (it: Complaint, at = -1): Complaint => (wasSent(it) || at >= 0 ? change(it, at >= 0 ? at : furthestSent(it), { sent: true, acknowledged: true }) : it);
// "I have not sent it" takes back an earlier "I sent it", unless some step has already answered.
export function unsend(it: Complaint): Complaint {
  return furthestSent(it) > 0 || it.steps.some(({ response }) => response !== null) ? it : { ...noComplaint(), isDenied: true };
}
// An answer counts only for a step that a complaint went to. Without one nothing changes, and Haq asks.
export function respond(it: Complaint, response: Response, at = -1): Complaint {
  const step = at >= 0 ? at : furthestSent(it);
  if (step < 0 || !it.steps[step].sent) return it;
  // An offer, or a decision nobody has described, does not take back that this step had failed.
  const now = it.steps[step].response;
  return now && failsStep(now) && !failsStep(response) ? it : change(it, step, { response });
}

// The step that is open now. It takes a complaint that was sent and an answer to it that did not solve it.
export function stageOf(it: Complaint): Stage {
  return STAGES[Math.min(Math.max(furthestFailed(it) + 1, furthestSent(it), 0), STAGES.length - 1)];
}
export const isAwaiting = (it: Complaint) => wasSent(it) && furthestSent(it) > furthestFailed(it);
