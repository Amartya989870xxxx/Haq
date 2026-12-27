// Asks the real Google whether it enforces PKCE. Stop `npm run dev` first, then run:
//   node --env-file=.env.local scripts/check-pkce.mjs
// It signs in once and deliberately sends a WRONG verifier. Google must refuse it.
// No token is kept or printed. If Google wrongly accepts, the token is revoked at once.
import { createServer } from "node:http";
import { CALLBACK_PATH, readConfig } from "../lib/gmail/config.ts";
import { pkceChallenge, randomId, safeEqual } from "../lib/gmail/crypto.ts";
import { authorizationUrl, revoke } from "../lib/gmail/google.ts";

const config = readConfig(process.env);
if (config.secure) throw new Error("Run this only with APP_ORIGIN on localhost");
const state = randomId();

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", config.origin);
  if (url.pathname !== CALLBACK_PATH) return void res.writeHead(404).end();
  let message;
  let passed = false;
  try {
    if (!safeEqual(url.searchParams.get("state") ?? "", state)) throw new Error("the state did not match");
    const code = url.searchParams.get("code");
    if (!code) throw new Error("Google did not return a code (was consent refused?)");
    const reply = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: config.redirectUri,
        grant_type: "authorization_code", code, code_verifier: randomId(), // not the one behind the challenge
      }),
    });
    const data = await reply.json();
    if (reply.ok) {
      const revoked = await revoke(data.refresh_token ?? data.access_token);
      message = `FAIL: Google accepted a wrong verifier. The token was ${revoked ? "revoked" : "NOT revoked: remove Haq at myaccount.google.com/connections"}.`;
    } else {
      passed = data.error === "invalid_grant" && /verifier/i.test(data.error_description ?? "");
      message = `${passed ? "PASS: Google refused the wrong verifier" : "UNCLEAR: Google refused, but not clearly because of the verifier"} (${data.error}: ${data.error_description}).`;
    }
  } catch (err) {
    message = `UNCLEAR: ${err.message}`;
  }
  res.writeHead(200, { "Content-Type": "text/plain", Connection: "close" }).end(`${message}\nYou can close this page.`);
  console.log(message);
  process.exitCode = passed ? 0 : 1;
  server.close();
});

server.on("error", (err) => {
  console.error(err.code === "EADDRINUSE" ? "That port is busy. Stop `npm run dev` first." : err.message);
  process.exitCode = 1;
});
server.listen(Number(new URL(config.origin).port || 80), "localhost", () => {
  console.log(`Open this address and sign in with your test account:\n\n${authorizationUrl(config, state, pkceChallenge(randomId()))}\n`);
});
