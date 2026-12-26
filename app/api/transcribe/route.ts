// Browser audio -> Sarvam Saaras (speech to text) -> transcript.
// The API key stays on the server and never reaches the browser.
export const maxDuration = 60;

const SARVAM_URL = "https://api.sarvam.ai/speech-to-text";
const MAX_BYTES = 4 * 1024 * 1024; // Vercel rejects bodies over 4.5 MB

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return fail("SARVAM_API_KEY is not set on the server.", 500);

  let audio: FormDataEntryValue | null;
  try {
    audio = (await request.formData()).get("audio");
  } catch {
    return fail("Expected form data with an audio file.", 400);
  }
  if (!(audio instanceof File) || audio.size === 0) {
    return fail("No audio received.", 400);
  }
  if (audio.size > MAX_BYTES) return fail("Recording is too large.", 413);

  // Browsers send "audio/webm;codecs=opus"; keep only "audio/webm".
  const type = audio.type.split(";")[0] || "audio/webm";
  const ext = type.includes("mp4") ? "mp4" : "webm";

  const body = new FormData();
  body.append("file", new Blob([await audio.arrayBuffer()], { type }), `question.${ext}`);
  body.append("model", "saaras:v4");
  body.append("mode", "codemix");
  body.append("language_code", "unknown"); // auto-detect

  try {
    const res = await fetch(SARVAM_URL, {
      method: "POST",
      headers: { "api-subscription-key": apiKey },
      body,
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) {
      console.error("Sarvam STT error", res.status, await res.text());
      return fail(`Speech service returned an error (${res.status}).`, 502);
    }
    const data = await res.json();
    return Response.json({
      transcript: data.transcript ?? "",
      languageCode: data.language_code ?? null,
    });
  } catch (err) {
    console.error("Sarvam STT request failed", err);
    return fail("Could not reach the speech service. Try again.", 502);
  }
}
