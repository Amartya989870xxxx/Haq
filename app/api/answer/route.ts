// Question text -> Sarvam 105B -> structured answer.
// The model may only use RULE below. Source and complaint channel are set in code.
export const maxDuration = 60;

const SARVAM_URL = "https://api.sarvam.ai/v2/chat/completions";

const SOURCE = "DGCA Civil Aviation Requirements, Section 3, Series M, Part IV (flight cancellation)";

const RULE = `FLIGHT CANCELLED BY THE AIRLINE (India)
1. Told at least two weeks before departure: the airline must arrange an alternate flight or a refund, as acceptable to the passenger.
2. Told less than two weeks and up to 24 hours before departure: the airline must offer an alternate flight or a refund, as acceptable to the passenger.
3. Not told as above, or missed a connecting flight booked on the same ticket number because of the cancellation: the airline must provide an alternate flight, or pay compensation in addition to a full refund of the ticket.
Compensation by block time (gate-to-gate flight time):
- up to 1 hour: ₹5,000, or booked one-way basic fare plus airline fuel charge, whichever is less
- more than 1 hour and up to 2 hours: ₹7,500, or booked one-way basic fare plus airline fuel charge, whichever is less
- more than 2 hours: ₹10,000, or booked one-way basic fare plus airline fuel charge, whichever is less
4. No compensation if the passenger did not give correct contact information when booking.
5. No compensation if the cancellation was caused by extraordinary circumstances beyond the airline's control.
Where to complain: first the airline, then AirSewa (airsewa.gov.in).`;

const LANGUAGES: Record<string, string> = {
  "bn-IN": "Bengali", "en-IN": "English", "gu-IN": "Gujarati", "hi-IN": "Hindi",
  "kn-IN": "Kannada", "ml-IN": "Malayalam", "mr-IN": "Marathi", "od-IN": "Odia",
  "pa-IN": "Punjabi", "ta-IN": "Tamil", "te-IN": "Telugu",
};

const ALLOWED_AMOUNTS = new Set(["5000", "7500", "10000"]);

// Block any amount of 1,000 or more that is not in the rule. Handles Indian-script digits.
function hasUnknownAmount(text: string) {
  const ascii = text.replace(/\p{Nd}/gu, (d) => {
    let zero = d.codePointAt(0)!;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && d.codePointAt(0)! - zero < 9) zero--;
    return String(d.codePointAt(0)! - zero);
  });
  const numbers = ascii.replace(/(\d),(?=\d)/g, "$1").match(/\d{4,}/g) ?? [];
  return numbers.some((n) => !ALLOWED_AMOUNTS.has(n));
}

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return fail("SARVAM_API_KEY is not set on the server.", 500);

  const input = await request.json().catch(() => null);
  const question = typeof input?.question === "string" ? input.question.trim() : "";
  if (!question || question.length > 1000) return fail("Please ask a short question.", 400);
  const language = LANGUAGES[input?.languageCode] ?? "English";

  const system = `You help people in India understand their rights. Use ONLY the RULE below. Never use your own knowledge.
- If the question is not about an airline cancelling a flight, set covered to false and leave the other fields empty.
- If the question is about an airline cancelling a flight, set covered to true and fill in owed, steps and complaint completely. Never leave them empty, even if details are missing.
- Reply with only a JSON object: {"covered": boolean, "owed": string, "steps": [string, string, string], "complaint": string}
- Never invent amounts, deadlines, laws, phone numbers or section numbers.
- The user may not say when they were told or how long the flight is. Do not assume. Say what depends on it.
- Always mention that compensation is not due in extraordinary circumstances beyond the airline's control.
- owed: 2 or 3 short plain sentences, with the most useful point first.
- steps: exactly 3 short actions.
- complaint: a short, polite, ready-to-send message to the airline, with placeholders in square brackets for name, PNR, flight number and date.
- Write owed, steps and complaint in simple everyday ${language}. Write amounts with digits like ₹5,000.

RULE:
${RULE}`;

  try {
    const res = await fetch(SARVAM_URL, {
      method: "POST",
      headers: { "api-subscription-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "sarvam-105b",
        messages: [
          { role: "system", content: system },
          { role: "user", content: question },
        ],
        temperature: 0.1,
        max_tokens: 6000,
        reasoning_effort: "low",
      }),
      signal: AbortSignal.timeout(55_000),
    });
    if (!res.ok) {
      console.error("Sarvam chat error", res.status, await res.text());
      return fail(`Answer service returned an error (${res.status}).`, 502);
    }

    const data = await res.json();
    const answer = JSON.parse(data.choices?.[0]?.message?.content?.match(/\{[\s\S]*\}/)?.[0] ?? "");
    if (answer.covered === false) return Response.json({ covered: false });

    const valid =
      answer.covered === true &&
      typeof answer.owed === "string" && answer.owed &&
      typeof answer.complaint === "string" && answer.complaint &&
      Array.isArray(answer.steps) && answer.steps.length > 0 &&
      answer.steps.every((s: unknown) => typeof s === "string");
    if (!valid || hasUnknownAmount([answer.owed, ...answer.steps, answer.complaint].join("\n"))) {
      console.error("Sarvam chat answer rejected", answer);
      return fail("I couldn't produce a safe answer. Please try again.", 502);
    }

    return Response.json({
      covered: true,
      owed: answer.owed,
      steps: answer.steps,
      complaint: answer.complaint,
      source: SOURCE,
    });
  } catch (err) {
    console.error("Sarvam chat request failed", err);
    return fail("Could not get an answer. Please try again.", 502);
  }
}
