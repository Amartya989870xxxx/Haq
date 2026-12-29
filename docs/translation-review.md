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
- `notSent` and `yourself` in `lib/reply.ts`: says that Haq has not sent anything, only prepares drafts, and does not submit complaints. `youSent` and `youHeard` say it to someone who sent the complaint themselves.
- `causeUnclear` in `lib/answer.ts`: says that Haq cannot tell whether compensation is due.
- `askSubmitted`, `cannotSettle` and `bothNext` in `lib/reply.ts`, and `notGround` in `lib/answer.ts`: a form filled in is not yet sent, Haq cannot settle a complaint, and the rule is not for trains or buses.
- Word lists for trains, buses, "scrapped" and a changed reason in `lib/facts.ts`, and for "both", a form filled in, and Haq calling or settling in `lib/complaint.ts`.
- `oneAtATime`, `notNoted`, `several` and `notedOther` in `lib/reply.ts`: Haq has not noted something, and says so.
- `refund`, `compensation`, `askOutstanding`, `staysOpen`, `tellWhenOver`, `letterMoney`, `askTime`, `noticeWaits` and `askLater` in `lib/reply.ts`: money that came is not the end of a problem, and "no" to `askOutstanding` closes it, so the question must not be readable the other way round.
- The words that tie a time to the flight, in `lib/facts.ts` (`FROM_WORD`, `LINK`, `MY_LEAVING`): "udaan se", "chalne se", "ছাড়ার". A wrong one takes "two hours ago" for two hours before departure.
- The words for who cancelled and for when they were told, in `lib/facts.ts`, above all the passive ("रद्द कर दी गई", "বাতিল করে দেওয়া হয়েছে").
- `contacted`, `notThat`, `askNotice`, `askStatus` and `meaning` in `lib/reply.ts`: calling the airline is not a complaint, and Haq has not noted something yet.
- All word lists in `lib/claims.ts`: refunds, refusals, silence, receipts and sending, and what is not one ("should have", "they say", half of it, a friend's money). A wrong one closes a complaint or opens the next step.
- Word lists in `lib/parts.ts` ("and", "but", words that say nothing by themselves) and `ALL` in `lib/complaint.ts` ("all three", "all of them"): a wrong one puts news on the wrong complaint.
- `notSentYet`, `acknowledged`, `decided` and `unsolved` in `lib/reply.ts`: a receipt must not read like a decision.
- Word lists in `lib/complaint.ts` (sent, received, still being looked into) and the causes in `lib/facts.ts` (weather, technical fault, too few crew): a wrong word gives a wrong step or amount.
- Numbers from one to sixty, and the romanised numbers, fractions and units, in `lib/facts.ts`: a wrong one gives a wrong amount.
- The Hindi letter uses "चुका/चुकी" because Haq does not know who is writing.
- `ifAirline` in `lib/answer.ts`: what the airline would owe *if* it cancelled. It must not read like a promise, and it comes just before the question who cancelled.
- `moneyMeaning`, `movedTo`, and `promised` and `refused` under `refund` and `compensation` in `lib/reply.ts`: a wrong word would have the person confirm money that did not come.
- The Bengali and Hindi words in `lib/facts.ts` and `lib/claims.ts` that say the airline did it ("Akasa আমার ফ্লাইট বাতিল করেছে"), that money came back, or that it was only promised.
- `-এর` after an airline's English name in Bengali.
- `askNext`, and `full` under `compensation`, in `lib/reply.ts`: Haq has not noted something yet, and will ask.
- The Hindi and Bengali words in `lib/claims.ts` for "will not give it back", for putting off or fearing ("कल", "शायद", "হয়তো"), and for "I have no further claim": a wrong one opens the next step or closes a problem.
- The words in `lib/facts.ts` for "on the airline's part" ("की तरफ़ से", "তরফে") and for something that belongs to a flight ("flight ka khana").
- `notSettled` in `lib/answer.ts`, and `unused` and `askFact` in `lib/reply.ts`: Haq has not taken as true what the person was not sure of. It must not sound as if Haq doubts the person.
- `costNoted`, `detail`, `haveDetails`, `noDetails` and `twoDetails` in `lib/reply.ts`: what the ticket cost, and what the person told Haq. The ticket cost must not read like a refund or compensation.
- `noGuarantee` and `notConfirmed` in `lib/reply.ts`: Haq promises no outcome and no amount.
- All word lists in `lib/doubt.ts` ("शायद", "पता नहीं", "হয়তো", "কিনা", "agar", "jodi"): a missing one lets a doubt become a fact in a letter, and a wrong one makes Haq ask again about something said clearly.
- Word lists in `lib/asked.ts` (what did I tell you, guarantee, proof), and `PNR`, `TICKET`, `COST`, `OTHER_MONEY`, `FIXES`, `NOT_BEFORE` and `NOT_AFTER` in `lib/details.ts`: a wrong one takes a refund for the ticket's cost, or the old amount for the new one.
- `TO_FIX` in `lib/details.ts` ("ठीक करना है", "ঠিক করতে চাই"): asks to correct an amount, and not for money.
- `ABOUT_COMPLAINT`, `NOT_ASKED_FOR`, `CANCELLED_IT` and `MY_OWN` in `lib/complaint.ts` ("रद्द करने को नहीं कहा", "বাতিল করতে বলিনি"): news of the cancellation, and not of a complaint. A wrong one stops Haq asking whether a complaint was sent.
- `isTheirWord` in `lib/facts.ts`: what the airline says, and not the person.

When a text has been checked, remove its `REVIEW:` comment and its row here. This is separate from the legal review in `register.md`.
