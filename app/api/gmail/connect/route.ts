// Starts Google sign-in. POST, so another website cannot start it for someone.
import { gmailConfig } from "../../../../lib/gmail/config.ts";
import { pkceChallenge } from "../../../../lib/gmail/crypto.ts";
import { authorizationUrl } from "../../../../lib/gmail/google.ts";
import { isSameOrigin, logFailure, redirect, reply, startFlow } from "../../../../lib/gmail/session.ts";
import { openStore } from "../../../../lib/gmail/store/index.ts";

export async function POST(request: Request) {
  const config = gmailConfig();
  if (!config) return reply({ error: "unavailable" }, 404);
  if (!isSameOrigin(request, config)) return reply({ error: "forbidden" }, 403);
  try {
    const { state, verifier, setCookie } = await startFlow(config, openStore(config));
    return redirect(authorizationUrl(config, state, pkceChallenge(verifier)), [setCookie]);
  } catch (err) {
    logFailure("connect", err);
    return redirect(`${config.origin}/app?gmail=failed`, []);
  }
}
