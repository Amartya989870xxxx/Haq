// Server only. What every request to the answer and voice routes must pass before it is read.
import { logProblem } from "./log.ts";

// The page turns each code into a sentence in the person's language (lib/problem.ts).
export type ProblemCode = "bad_request" | "forbidden" | "too_large" | "too_fast" | "used_up" | "unavailable" | "failed";

export function problem(error: ProblemCode, status: number, retryAfter?: number) {
  return Response.json({ error }, { status, headers: retryAfter ? { "Retry-After": String(retryAfter) } : {} });
}

type Env = Record<string, string | undefined>;

// Every request that comes over a network names a host. One without is a unit test or a script
// calling the function itself. On a real site nothing is excused.
export const isDirectCall = (request: Request, env: Env = process.env) =>
  env.NODE_ENV !== "production" && !env.VERCEL && request.headers.get("host") === null;

// Another website must not be able to spend Haq's credits through its visitors' browsers. Browsers
// send Origin with every POST, and a page cannot change it. A program can, so this does not stop
// one: the usage limits do.
export function isSameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;
  try {
    const { host, protocol } = new URL(request.headers.get("origin") ?? "");
    return /^https?:$/.test(protocol) && host === request.headers.get("host");
  } catch {
    return false;
  }
}

// Stops reading as soon as there is too much, whatever Content-Length says. null: too large.
export async function readBody(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const reader = request.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.length;
    if (size > maxBytes) {
      await reader?.cancel().catch(() => {});
      return null;
    }
    parts.push(part.value);
  }
  const body = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    body.set(part, at);
    at += part.length;
  }
  return body;
}

// Wraps a route: checks where the request came from, keeps answers out of every cache, and lets no
// unexpected error reach Next.js, which would log its text.
export function guarded(where: "answer" | "transcribe", handle: (request: Request) => Promise<Response>) {
  return async function POST(request: Request): Promise<Response> {
    const respond = async () => {
      if (!isDirectCall(request) && !isSameOrigin(request)) return problem("forbidden", 403);
      return handle(request);
    };
    const response = await respond().catch((err) => {
      logProblem(where, err);
      return problem("failed", 500);
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
}
