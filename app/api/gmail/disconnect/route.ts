// Deletes our copy first, then tells Google to cancel the permission.
import { gmailConfig } from "../../../../lib/gmail/config.ts";
import { revoke } from "../../../../lib/gmail/google.ts";
import { clearCookie, isSameOrigin, loadSession, logFailure, reply } from "../../../../lib/gmail/session.ts";
import { openStore } from "../../../../lib/gmail/store/index.ts";

export const maxDuration = 30;

export async function POST(request: Request) {
  const config = gmailConfig();
  if (!config) return reply({ error: "unavailable" }, 404);
  if (!isSameOrigin(request, config)) return reply({ error: "forbidden" }, 403);
  try {
    const session = await loadSession(request, config, openStore(config));
    await session?.remove();
    // `revoked: false` makes the page explain how to remove access in the Google account.
    const revoked = session ? await revoke(session.refreshToken) : false;
    return reply({ revoked }, 200, [clearCookie(config, "session")]);
  } catch (err) {
    logFailure("disconnect", err);
    return reply({ error: "failed" }, 502);
  }
}
