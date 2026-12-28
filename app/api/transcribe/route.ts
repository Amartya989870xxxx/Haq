// Browser audio -> Sarvam Saaras (speech to text) -> transcript.
// The API key stays on the server and never reaches the browser.
import { takePlace } from "../../../lib/guard/limits.ts";
import { logProblem, SafeError } from "../../../lib/guard/log.ts";
import { guarded, problem, readBody } from "../../../lib/guard/request.ts";
import { callSarvam, sarvamFailed } from "../../../lib/guard/sarvam.ts";

export const maxDuration = 60;

const SARVAM_URL = "https://api.sarvam.ai/speech-to-text";
const TIMEOUT_MS = 45_000;
const MAX_BYTES = 2 * 1024 * 1024; // the page records 25 seconds, which is well under 1 MB

export const POST = guarded("transcribe", respond);

async function respond(request: Request): Promise<Response> {
  // Counted before the recording is read, because reading it is the slow part.
  const refused = await takePlace("voice", request);
  if (refused) return refused;
  const bytes = await readBody(request, MAX_BYTES);
  if (!bytes) return problem("too_large", 413);

  const type = request.headers.get("content-type") ?? "";
  const form = await new Response(bytes, { headers: { "Content-Type": type } }).formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File) || audio.size === 0) return problem("bad_request", 400);

  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    logProblem("transcribe", new SafeError("SARVAM_API_KEY is not set"));
    return problem("unavailable", 503);
  }

  // Browsers send "audio/webm;codecs=opus"; keep only "audio/webm".
  const sent = audio.type.split(";")[0];
  const kind = /^(audio|video)\/[\w.+-]{1,40}$/.test(sent) ? sent : "audio/webm";
  const body = new FormData();
  body.append("file", new Blob([await audio.arrayBuffer()], { type: kind }), `question.${kind.includes("mp4") ? "mp4" : "webm"}`);
  body.append("model", "saaras:v4");
  body.append("mode", "codemix");
  body.append("language_code", "unknown"); // auto-detect

  // Never tried again by itself: a second try costs as much as the first. The page keeps the
  // recording, and the person decides.
  try {
    const data = (await callSarvam(SARVAM_URL, { body }, apiKey, TIMEOUT_MS)) as { transcript?: unknown; language_code?: unknown } | null;
    return Response.json({
      transcript: typeof data?.transcript === "string" ? data.transcript : "",
      languageCode: typeof data?.language_code === "string" ? data.language_code : null,
    });
  } catch (err) {
    logProblem("transcribe", err);
    return sarvamFailed(err);
  }
}
