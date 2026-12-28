import type { ErrorKey } from "./i18n";

// What the page says when the server turned a request away. Anything unexpected, such as an error
// page from the host, gets the usual message.
const SAYS = {
  answer: { too_fast: "tooFast", used_up: "usedUp", unavailable: "unavailable", other: "answerFailed" },
  voice: { too_fast: "tooFast", used_up: "voiceUsedUp", unavailable: "voiceUnavailable", other: "speechFailed" },
} as const satisfies Record<string, Record<string, ErrorKey>>;

export type Failure<K extends keyof typeof SAYS> = (typeof SAYS)[K][keyof (typeof SAYS)[K]];

export async function failureOf<K extends keyof typeof SAYS>(kind: K, res: Response): Promise<Failure<K>> {
  const says = SAYS[kind];
  const code = await res.json().then((data) => data?.error, () => null);
  return says[(typeof code === "string" && Object.hasOwn(says, code) ? code : "other") as keyof typeof says];
}
