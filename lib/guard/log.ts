// Server only. The one place the answer and voice routes write to the log.
//
// People tell Haq private things, and error texts can repeat them: a JSON error quotes the reply it
// could not read, and Sarvam's error replies can quote the request. So nothing from an error is
// logged except its kind: a SafeError, whose text Haq wrote itself, or the name of its class.
export class SafeError extends Error {}

export const kindOf = (err: unknown) => (err instanceof SafeError ? err.message : err instanceof Error && /^\w{1,40}$/.test(err.name) ? err.name : "unknown");

export function logProblem(where: "answer" | "transcribe" | "limits", err: unknown) {
  console.error(`Haq ${where}: ${kindOf(err)}`);
}
