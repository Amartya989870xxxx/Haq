// Loaded into the test server only. Stands in for Sarvam and Google, so browser tests cost nothing
// and touch no real account. Any other outside address is blocked.
const realFetch = globalThis.fetch;
let speech = 0; // the first recording does not get through
let failures = 0; // "busy line" fails until it is tried again by hand
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url)) return realFetch(input, init);
  if (url.includes("speech-to-text")) return speech++ === 0 ? new Response("down", { status: 503 }) : Response.json({ transcript: "The airline cancelled my flight", language_code: "en-IN" });
  if (url.includes("sarvam")) {
    const [system, user] = JSON.parse(init.body).messages;
    const message = user.content.split("New message:").at(-1);
    if (message.includes("busy line") && failures++ < 4) return new Response("busy", { status: 429 });
    const reply = system.content.includes('"happened"')
      ? { case: "1", problemQuote: null, happened: "not_said", wants: /number|नंबर|নম্বর/.test(message) ? "contact" : /letter/.test(message) ? "letter" : /what now/i.test(message) ? "next_step" : "nothing_specific", status: /refused/.test(message) ? "refused" : "not_said", statusQuote: /refused/.test(message) ? "refused" : null }
      : {
          event: /cancel/i.test(user.content) ? "flight_cancelled" : null,
          cancelledBy: /cancel/i.test(user.content) ? "airline" : null,
          airlineQuote: user.content.match(/Zoom Air/)?.[0] ?? null,
          flightDateQuote: user.content.match(/\d+ December 2026/)?.[0] ?? null,
          fromQuote: user.content.match(/(\w+) to \w+ flight/)?.[1] ?? null,
          toQuote: user.content.match(/\w+ to (\w+) flight/)?.[1] ?? null,
          noticeQuote: user.content.match(/\d+ (hours|days) before/)?.[0] ?? null,
          durationQuote: user.content.match(/\d+ (minute|hour) flight/)?.[0] ?? null,
        };
    return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
  }
  throw new Error(`blocked in tests: ${url}`);
};
