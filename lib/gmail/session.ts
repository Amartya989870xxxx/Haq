// Server only. The browser holds random IDs in HttpOnly cookies. Everything else stays here.
import type { GmailConfig } from "./config.ts";
import { randomId, safeEqual, seal, sha256, unseal } from "./crypto.ts";
import type { GmailStore } from "./store/types.ts";

const SESSION_SECONDS = 7 * 24 * 60 * 60;
const FLOW_SECONDS = 10 * 60;

type CookieKind = "session" | "flow";
type Session = { refreshToken: string; expiresAt: number };
type Flow = { stateHash: string; verifier: string; expiresAt: number };

// "__Host-" makes browsers insist on https, this exact host, and the whole site path.
function cookieName(config: GmailConfig, kind: CookieKind) {
  return `${config.secure ? "__Host-" : ""}haq_${kind}`;
}

function cookie(config: GmailConfig, kind: CookieKind, value: string, maxAge: number) {
  // Lax, not Strict: Strict cookies would be missing when Google sends the person back.
  return `${cookieName(config, kind)}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${config.secure ? "; Secure" : ""}`;
}

export const clearCookie = (config: GmailConfig, kind: CookieKind) => cookie(config, kind, "", 0);

function readCookie(request: Request, config: GmailConfig, kind: CookieKind) {
  const prefix = `${cookieName(config, kind)}=`;
  const pair = (request.headers.get("cookie") ?? "").split(/;\s*/).find((part) => part.startsWith(prefix));
  const value = pair?.slice(prefix.length) ?? "";
  return /^[\w-]{43}$/.test(value) ? value : null;
}

// CSRF check for every POST: it must come from a page on exactly our own address.
export function isSameOrigin(request: Request, config: GmailConfig) {
  const site = request.headers.get("sec-fetch-site");
  return request.headers.get("origin") === config.origin && (site === null || site === "same-origin");
}

async function save(config: GmailConfig, store: GmailStore, kind: CookieKind, data: Session | Flow, seconds: number) {
  const id = randomId();
  const key = `${kind}:${sha256(id)}`; // A leaked store does not reveal usable cookie values.
  await store.put(key, seal(data, config.key, key), seconds);
  return cookie(config, kind, id, seconds);
}

export async function startFlow(config: GmailConfig, store: GmailStore) {
  const state = randomId();
  const verifier = randomId();
  const flow: Flow = { stateHash: sha256(state), verifier, expiresAt: Date.now() + FLOW_SECONDS * 1000 };
  return { state, verifier, setCookie: await save(config, store, "flow", flow, FLOW_SECONDS) };
}

// Works once. Returns the PKCE verifier only when the state belongs to this browser.
export async function finishFlow(request: Request, config: GmailConfig, store: GmailStore, state: string | null) {
  const id = readCookie(request, config, "flow");
  if (!id || !state) return null;
  const key = `flow:${sha256(id)}`;
  const sealed = await store.take(key);
  if (!sealed) return null;
  try {
    const flow = unseal(sealed, config.key, key) as Flow;
    return flow.expiresAt > Date.now() && safeEqual(flow.stateHash, sha256(state)) ? flow.verifier : null;
  } catch {
    return null;
  }
}

// Always a new ID, so an ID planted before sign-in is useless.
export function createSession(config: GmailConfig, store: GmailStore, refreshToken: string) {
  return save(config, store, "session", { refreshToken, expiresAt: Date.now() + SESSION_SECONDS * 1000 }, SESSION_SECONDS);
}

export async function loadSession(request: Request, config: GmailConfig, store: GmailStore) {
  const id = readCookie(request, config, "session");
  if (!id) return null;
  const key = `session:${sha256(id)}`;
  const sealed = await store.get(key);
  if (!sealed) return null;
  const remove = () => store.delete(key);
  try {
    const session = unseal(sealed, config.key, key) as Session;
    if (session.expiresAt > Date.now()) {
      return {
        refreshToken: session.refreshToken,
        remove,
        // Keeps the original end time: a new Google token does not extend the session.
        replaceToken: (refreshToken: string) =>
          store.put(key, seal({ ...session, refreshToken }, config.key, key), Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000))),
      };
    }
  } catch {
    // Changed, or sealed with an old key. Remove it and ask the person to connect again.
  }
  await remove();
  return null;
}

export function reply(body: unknown, status = 200, setCookies: string[] = []) {
  const res = Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  setCookies.forEach((value) => res.headers.append("Set-Cookie", value));
  return res;
}

export function redirect(location: string, setCookies: string[]) {
  const res = new Response(null, {
    status: 303,
    headers: { Location: location, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  setCookies.forEach((value) => res.headers.append("Set-Cookie", value));
  return res;
}

// Our own messages never contain tokens, codes or email text. A built-in error, such as one about
// unreadable JSON, can quote what it was given, so only its name is logged.
export function logFailure(where: string, err: unknown) {
  console.error(`Gmail ${where} failed:`, err instanceof Error ? (err.name === "Error" ? `Error ${err.message}` : err.name) : "unknown");
}
