// Server only. Every call Haq makes to Sarvam goes through here, so none can log a reply, wait
// without end, or be repeated when that cannot help.
import { SafeError } from "./log.ts";
import { problem } from "./request.ts";

const LONGEST_WAIT_S = 5;

// credits: none left. key: refused. busy: too many calls. down: their fault or the network.
// rejected: they did not accept what was sent. unreadable: a reply that makes no sense.
type Trouble = "credits" | "key" | "busy" | "down" | "timeout" | "rejected" | "unreadable";

export class SarvamError extends SafeError {
  trouble: Trouble;
  retryAfter: number;
  constructor(trouble: Trouble, status?: number, retryAfter = 0) {
    super(`Sarvam ${trouble}${status ? ` (${status})` : ""}`);
    this.trouble = trouble;
    this.retryAfter = retryAfter;
  }
}

// https://docs.sarvam.ai/api/getting-started/errors-troubleshooting: retry only 429, 500, 502 and
// 503, and a 429 about a used-up budget does not clear by waiting.
function troubleOf(status: number, code: unknown): Trouble {
  if (status === 402 || code === "insufficient_quota_error" || code === "seat_budget_exhausted_error") return "credits";
  if (status === 401 || status === 403) return "key";
  if (status === 429) return "busy";
  return status >= 500 ? "down" : "rejected";
}

export async function callSarvam(url: string, init: { headers?: Record<string, string>; body: BodyInit }, apiKey: string, timeoutMs: number): Promise<unknown> {
  const isLate = (err: unknown) => err instanceof Error && err.name === "TimeoutError";
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { ...init.headers, "api-subscription-key": apiKey }, body: init.body, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new SarvamError(isLate(err) ? "timeout" : "down");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null); // only its error code is looked at
    throw new SarvamError(troubleOf(res.status, data?.error?.code), res.status, Number(res.headers.get("retry-after")) || 0);
  }
  return res.json().catch((err) => {
    throw new SarvamError(isLate(err) ? "timeout" : "unreadable");
  });
}

// Anything that is not a SarvamError is a reply Haq could not use, which a second try may fix.
export const mayRetry = (err: unknown) =>
  !(err instanceof SarvamError) || (err.trouble !== "credits" && err.trouble !== "key" && err.trouble !== "rejected" && err.retryAfter <= LONGEST_WAIT_S);

export const waitFor = (err: unknown, usualMs: number) => Math.max(usualMs, err instanceof SarvamError ? err.retryAfter * 1000 : 0);

// Without credits or a working key, trying again in a minute is bad advice.
export const sarvamFailed = (err: unknown) =>
  err instanceof SarvamError && (err.trouble === "credits" || err.trouble === "key") ? problem("unavailable", 503) : problem("failed", 502);
