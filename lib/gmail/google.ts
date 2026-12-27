// Server only. Every call Haq makes to Google is in this file: exchange a code, refresh,
// revoke, and create a draft. There is deliberately no code to send or read email.
import { GMAIL_SCOPE, type GmailConfig } from "./config.ts";

const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOKE = "https://oauth2.googleapis.com/revoke";
const CREATE_DRAFT = "https://gmail.googleapis.com/gmail/v1/users/me/drafts";

// "revoked": the person must connect again. "failed": try again later.
export type GoogleFailure = "revoked" | "failed";

export class GoogleError extends Error {
  kind: GoogleFailure;
  constructor(kind: GoogleFailure, detail: string) {
    super(detail);
    this.kind = kind;
  }
}

function post(url: string, init: { headers?: Record<string, string>; body: URLSearchParams | string }) {
  return fetch(url, { method: "POST", ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
}

export function authorizationUrl(config: GmailConfig, state: string, challenge: string) {
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPE,
    access_type: "offline",
    prompt: "consent", // Google returns a refresh token only when it asks for consent.
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

type Tokens = { access_token?: string; refresh_token?: string; scope?: string };

async function requestTokens(config: GmailConfig, fields: Record<string, string>): Promise<Tokens> {
  const res = await post(TOKEN, {
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...fields }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Only Google's short error code is kept. The full reply is never logged.
    const code = /^[a-z_]{1,40}$/.test(data.error) ? data.error : "unknown";
    throw new GoogleError(code === "invalid_grant" ? "revoked" : "failed", `token ${res.status} ${code}`);
  }
  return data;
}

export function exchangeCode(config: GmailConfig, code: string, verifier: string) {
  return requestTokens(config, {
    grant_type: "authorization_code",
    code,
    redirect_uri: config.redirectUri,
    code_verifier: verifier,
  });
}

export async function refreshAccess(config: GmailConfig, refreshToken: string) {
  const data = await requestTokens(config, { grant_type: "refresh_token", refresh_token: refreshToken });
  if (!data.access_token) throw new GoogleError("failed", "refresh returned no access token");
  return { accessToken: data.access_token, newRefreshToken: data.refresh_token ?? null };
}

// Exactly the one permission we asked for: nothing missing, nothing extra.
export function hasOnlyComposeScope(scope: string | undefined) {
  const granted = (scope ?? "").split(" ").filter(Boolean);
  return granted.length === 1 && granted[0] === GMAIL_SCOPE;
}

// True when Google has no working permission left for this token.
export async function revoke(token: string): Promise<boolean> {
  try {
    const res = await post(REVOKE, { body: new URLSearchParams({ token }) });
    if (res.ok) return true;
    return (await res.json()).error === "invalid_token"; // already revoked or expired
  } catch {
    return false;
  }
}

export async function createDraft(accessToken: string, raw: string) {
  const res = await post(CREATE_DRAFT, {
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw } }),
  });
  if (res.ok) return;
  const data = await res.json().catch(() => ({}));
  const reason = data.error?.errors?.[0]?.reason;
  const code = /^[A-Za-z]{1,40}$/.test(reason) ? reason : "unknown";
  throw new GoogleError(res.status === 401 || code === "insufficientPermissions" ? "revoked" : "failed", `draft ${res.status} ${code}`);
}
