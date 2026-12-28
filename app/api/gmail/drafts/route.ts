// Creates one draft in the person's own Gmail, only when they press the button. Never sends.
import { gmailConfig } from "../../../../lib/gmail/config.ts";
import { createDraft, GoogleError, refreshAccess } from "../../../../lib/gmail/google.ts";
import { buildDraft, SUBJECTS } from "../../../../lib/gmail/message.ts";
import { OTHER_AIRLINE, recipientFor } from "../../../../lib/gmail/recipients.ts";
import { clearCookie, isSameOrigin, loadSession, logFailure, reply } from "../../../../lib/gmail/session.ts";
import { openStore } from "../../../../lib/gmail/store/index.ts";
import { readBody } from "../../../../lib/guard/request.ts";
import { findAirline } from "../../../../lib/register/contacts.ts";

export const maxDuration = 45;
const MAX_LETTER = 6000;
const MAX_BYTES = 64 * 1024;

function parse(text: string) {
  try {
    const { airline, language, complaint, stage = "first" } = JSON.parse(text);
    if (typeof complaint !== "string" || !complaint.trim() || complaint.length > MAX_LETTER) return null;
    if (typeof language !== "string" || !Object.hasOwn(SUBJECTS, language)) return null;
    if (typeof airline !== "string" || (airline !== OTHER_AIRLINE && !findAirline(airline))) return null;
    if (stage !== "first" && stage !== "nodal" && stage !== "appellate") return null;
    // The page sends an airline and a step, never an address. Only our verified list can fill in "To".
    return { complaint, subject: SUBJECTS[language as keyof typeof SUBJECTS], to: recipientFor(airline, stage) };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const config = gmailConfig();
  if (!config) return reply({ error: "unavailable" }, 404);
  if (!isSameOrigin(request, config)) return reply({ error: "forbidden" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({ error: "bad_request" }, 415);
  const body = await readBody(request, MAX_BYTES);
  if (!body) return reply({ error: "too_large" }, 413);
  const input = parse(new TextDecoder().decode(body));
  if (!input) return reply({ error: "bad_request" }, 400);

  const reconnect = () => reply({ error: "reconnect" }, 401, [clearCookie(config, "session")]);
  let session: Awaited<ReturnType<typeof loadSession>> = null;
  try {
    session = await loadSession(request, config, openStore(config));
    if (!session) return reconnect();
    const { accessToken, newRefreshToken } = await refreshAccess(config, session.refreshToken);
    if (newRefreshToken) await session.replaceToken(newRefreshToken);
    await createDraft(accessToken, buildDraft({ to: input.to, subject: input.subject, body: input.complaint }));
    return reply({ to: input.to });
  } catch (err) {
    logFailure("draft", err);
    if (err instanceof GoogleError && err.kind === "revoked") {
      await session?.remove().catch((error) => logFailure("cleanup", error));
      return reconnect();
    }
    return reply({ error: "failed" }, 502);
  }
}
