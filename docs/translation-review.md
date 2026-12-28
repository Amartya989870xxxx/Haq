# Hindi and Bengali wording to check

These texts were written by an AI and have **not** been checked by a fluent reader. Each place has a `REVIEW:` comment in the code.

| Where | What |
|---|---|
| `lib/reply.ts`: `HI`, `BN` | Follow-up replies, escalation letters, complaint steps |
| `lib/i18n/hi.ts`, `lib/i18n/bn.ts`: `notRead` to the end of `reply` | Contact card labels, messages about something that failed |
| `lib/i18n/hi.ts`, `lib/i18n/bn.ts`: `tooFast` to `voiceUnavailable` in `errors` | Usage limits, and Haq being unavailable |
| `lib/answer.ts`: `HI`, `BN` | The main flight answer, its complaint letter, and Haq's questions |

**Check especially**

- `lib/answer.ts`, from `scope` to `letterForeign`, `needOperator`, and `accepted` in `lib/reply.ts`: these say when Haq *cannot* claim something, so a small slip changes the meaning.
- Word lists that read Hindi, Bengali and romanised messages: `POSSIBLE` in `lib/facts.ts`, `POINTS` in `lib/case.ts`, `lib/dates.ts`, `lib/places.ts`, and `readOrigin` in `lib/details.ts`.
- Kept in English or spelled by sound, on purpose: PNR, AirSewa, नोडल ऑफिसर / নোডাল অফিসার, अपीलेट अथॉरिटी / অ্যাপিলেট অথরিটি.
- The Hindi letter uses "चुका/चुकी" because Haq does not know who is writing.
- `-এর` after an airline's English name in Bengali.

When a text has been checked, remove its `REVIEW:` comment and its row here. This is separate from the legal review in `register.md`.
