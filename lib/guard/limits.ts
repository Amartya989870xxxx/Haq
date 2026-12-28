// Server only. How often one visitor, and everyone together, may use the parts of Haq that cost money.
//
// On a real site the counts are in Redis, and without Redis nobody is served: no counting means no
// ceiling on the bill. See docs/security.md.
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { redisCommand } from "../redis.ts";
import { logProblem, SafeError } from "./log.ts";
import { isDirectCall, problem } from "./request.ts";

type Env = Record<string, string | undefined>;
export type Kind = "answer" | "voice";
export type Rule = { key: string; limit: number; seconds: number };
type Taken = { blocked: number; wait: number }; // `blocked` is the rule that is full, counted from 1, or 0
type Counter = (rules: Rule[]) => Promise<Taken>;

const MINUTE = 60;
const DAY = 24 * 60 * 60;

// Setting, and its value when it is not set. 0 turns the feature off.
export const LIMITS = {
  answer: { minute: ["HAQ_ANSWERS_PER_MINUTE", 10], day: ["HAQ_ANSWERS_PER_DAY", 100], everyone: ["HAQ_ANSWERS_PER_DAY_EVERYONE", 2000] },
  voice: { minute: ["HAQ_VOICE_PER_MINUTE", 5], day: ["HAQ_VOICE_PER_DAY", 40], everyone: ["HAQ_VOICE_PER_DAY_EVERYONE", 500] },
} as const;

// A mistyped limit is an error, not "no limit".
function numberOf([name, usual]: readonly [string, number], env: Env) {
  const value = env[name]?.trim();
  if (!value) return usual;
  if (!/^\d{1,7}$/.test(value)) throw new SafeError(`${name} must be a whole number`);
  return Number(value);
}

// Longest wait first, so someone who has used up the day is not told to wait a minute.
export function rulesFor(kind: Kind, visitor: string, env: Env = process.env): Rule[] {
  const { minute, day, everyone } = LIMITS[kind];
  return [
    { key: `haq:limit:${kind}:day:${visitor}`, limit: numberOf(day, env), seconds: DAY },
    { key: `haq:limit:${kind}:day:everyone`, limit: numberOf(everyone, env), seconds: DAY },
    { key: `haq:limit:${kind}:minute:${visitor}`, limit: numberOf(minute, env), seconds: MINUTE },
  ];
}

// Redis runs a script as one step, so requests that arrive together cannot all take the last place.
// A refused request counts nowhere: hammering Haq does not use up the day, or anyone else's share.
export const SCRIPT = `
for i, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') >= tonumber(ARGV[i * 2 - 1]) then
    return { i, redis.call('TTL', key) }
  end
end
for i, key in ipairs(KEYS) do
  redis.call('INCR', key)
  if redis.call('TTL', key) < 0 then redis.call('EXPIRE', key, ARGV[i * 2]) end
end
return { 0, 0 }`;

export function redisCounter(url: string, token: string): Counter {
  return async (rules) => {
    const reply = await redisCommand(url, token, ["EVAL", SCRIPT, rules.length, ...rules.map(({ key }) => key), ...rules.flatMap(({ limit, seconds }) => [limit, seconds])], 3_000);
    if (!Array.isArray(reply) || reply.length !== 2 || !reply.every(Number.isInteger) || reply[0] < 0 || reply[0] > rules.length) throw new SafeError("Redis gave an unexpected reply");
    return { blocked: reply[0], wait: reply[1] };
  };
}

// For one computer only. Each route can load its own copy of this module, so the counts are shared
// through globalThis.
const shared = globalThis as typeof globalThis & { haqLimits?: Map<string, { used: number; until: number }> };

export const memoryCounter: Counter = async (rules) => {
  const counts = (shared.haqLimits ??= new Map());
  const now = Date.now();
  for (const [key, { until }] of counts) if (until <= now) counts.delete(key);
  const full = rules.findIndex(({ key, limit }) => (counts.get(key)?.used ?? 0) >= limit);
  if (full >= 0) return { blocked: full + 1, wait: Math.ceil(((counts.get(rules[full].key)?.until ?? now) - now) / 1000) };
  for (const { key, seconds } of rules) {
    const { used, until } = counts.get(key) ?? { used: 0, until: now + seconds * 1000 };
    counts.set(key, { used: used + 1, until });
  }
  return { blocked: 0, wait: 0 };
};

// Memory is only for `npm run dev`, or a production build tried on this same computer.
export function openCounter(host: string | null, env: Env = process.env): Counter {
  const isLocal = !env.VERCEL && (env.NODE_ENV !== "production" || (env.HAQ_LIMIT_STORE === "memory" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? "")));
  if (isLocal) return memoryCounter;
  const url = env.UPSTASH_REDIS_REST_URL?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url?.startsWith("https://") || !token) throw new SafeError("UPSTASH_REDIS_REST_URL (https) and UPSTASH_REDIS_REST_TOKEN are needed to count usage");
  return redisCounter(url, token);
}

// One home can use any address in its /64 block of IPv6, so the block is the visitor.
function network(address: string) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (mapped || isIP(address) === 4) return mapped ?? address;
  const [left, right] = new URL(`http://[${address}]`).hostname.slice(1, -1).split("::");
  const start = left ? left.split(":") : [];
  const end = right ? right.split(":") : [];
  return [...start, ...Array(8 - start.length - end.length).fill("0"), ...end].slice(0, 4).join(":");
}

// Vercel replaces x-forwarded-for with the real address. Anywhere else a caller can write what they
// like in it, so it is not believed there and everyone shares one count. The address itself is never
// stored: only a keyed hash, which cannot be turned back by trying every address.
export function visitorOf(request: Request, env: Env = process.env) {
  const address = env.VERCEL ? (request.headers.get("x-forwarded-for")?.trim() ?? "") : "";
  if (!isIP(address) || address.includes("%")) return "unknown";
  return createHmac("sha256", env.UPSTASH_REDIS_REST_TOKEN ?? "").update(`visitor ${network(address)}`).digest("base64url").slice(0, 22);
}

// Takes one place before any money is spent. A response means "stop and send this".
export async function takePlace(kind: Kind, request: Request, env: Env = process.env): Promise<Response | null> {
  if (isDirectCall(request, env)) return null;
  try {
    const rules = rulesFor(kind, visitorOf(request, env), env);
    const { blocked, wait } = await openCounter(request.headers.get("host"), env)(rules);
    if (!blocked) return null;
    const { seconds, key } = rules[blocked - 1];
    const retryAfter = wait > 0 && wait <= seconds ? wait : seconds;
    if (key.endsWith(":everyone")) {
      logProblem("limits", new SafeError(`the daily ${kind} limit for everyone is used up`));
      return problem("unavailable", 503, retryAfter);
    }
    return problem(seconds === MINUTE ? "too_fast" : "used_up", 429, retryAfter);
  } catch (err) {
    logProblem("limits", err);
    return problem("unavailable", 503);
  }
}
