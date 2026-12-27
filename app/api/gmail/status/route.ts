// Tells the page whether to show Gmail, and whether this browser is connected.
import { gmailConfig } from "../../../../lib/gmail/config.ts";
import { loadSession, logFailure, reply } from "../../../../lib/gmail/session.ts";
import { openStore } from "../../../../lib/gmail/store/index.ts";

export async function GET(request: Request) {
  const cookies = request.headers.get("cookie"); // Read first, so this is never answered from a build-time copy.
  const config = gmailConfig();
  if (!config) return reply({ available: false, connected: false });
  try {
    const session = cookies ? await loadSession(request, config, openStore(config)) : null;
    return reply({ available: true, connected: session !== null });
  } catch (err) {
    logFailure("status", err);
    return reply({ available: false, connected: false });
  }
}
