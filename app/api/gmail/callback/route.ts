// Google sends the person back here. The next address is always one of ours, never from the request.
import { gmailConfig } from "../../../../lib/gmail/config.ts";
import { exchangeCode, hasOnlyComposeScope, revoke } from "../../../../lib/gmail/google.ts";
import { clearCookie, createSession, finishFlow, loadSession, logFailure, redirect, reply } from "../../../../lib/gmail/session.ts";
import { openStore } from "../../../../lib/gmail/store/index.ts";

export const maxDuration = 30;

export async function GET(request: Request) {
  // Keep this first. If the settings check could return before the request is read, Next.js would
  // save that answer at build time and give it to everyone.
  const query = new URL(request.url).searchParams;
  const config = gmailConfig();
  if (!config) return reply({ error: "unavailable" }, 404);
  const home = (result: "connected" | "denied" | "permission" | "failed", cookies: string[] = []) =>
    redirect(`${config.origin}/app?gmail=${result}`, [clearCookie(config, "flow"), ...cookies]);

  try {
    const store = openStore(config);
    const one = (name: string) => (query.getAll(name).length === 1 ? query.get(name) : null);

    // First: did this browser start this sign-in? Nothing else is read before that.
    const verifier = await finishFlow(request, config, store, one("state"));
    if (!verifier) return home("failed");
    if (query.has("iss") && one("iss") !== "https://accounts.google.com") return home("failed");
    if (query.has("error")) return home(one("error") === "access_denied" ? "denied" : "failed");
    const code = one("code");
    if (!code) return home("failed");

    // The PKCE verifier is always sent. If Google rejects it, sign-in fails; there is no retry without it.
    const tokens = await exchangeCode(config, code, verifier);
    if (!hasOnlyComposeScope(tokens.scope) || !tokens.refresh_token) {
      const token = tokens.refresh_token ?? tokens.access_token;
      if (token) await revoke(token);
      return home("permission");
    }

    const previous = await loadSession(request, config, store);
    const session = await createSession(config, store, tokens.refresh_token);
    await previous?.remove();
    return home("connected", [session]);
  } catch (err) {
    logFailure("callback", err);
    return home("failed");
  }
}
