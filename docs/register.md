# The register

`lib/register/` holds the official documents, the rules Haq applies, and where complaints go. If it is not here, Haq must not say it.

| File | Holds |
|---|---|
| `sources.ts` | Official documents: title, issuer, link, version, and publication, effective and retrieval dates |
| `rules.ts` | Each rule: paragraphs, amounts, conditions, exceptions, known limits, tests and sign-offs |
| `contacts.ts` | Each airline's complaint steps, in the order on its own website |

## Four separate statuses

| Status | Means | Does not mean |
|---|---|---|
| Official source verified | Someone opened the official document and read the provisions | Haq applies it correctly |
| Rule interpretation implemented | The code applies the rule and its tests pass | A lawyer agrees |
| Human legal review completed | A named, qualified person checked this version | It may go live |
| Production approval granted | A named person allowed this version to go live | |

`statusOf` reports them. `mayAnswer` decides whether a rule can be used:

- In production, all four are needed. Otherwise the answer route returns `{ covered: false, waiting: true }` before calling Sarvam.
- `npm run dev` can use a rule that has only the first two. Its answers say "Not yet legally reviewed".
- To try a production build on your own computer, set `HAQ_UNREVIEWED_RULES=local`. Never set it on a server. It works only at a localhost address, and never on Vercel.

**Now:** the flight cancellation rule has the first two only.

## Signing a rule

1. The reviewer reads the official document, the rule in `rules.ts`, and the wording in `lib/answer.ts` and `lib/reply.ts` in all three languages.
2. Fill in `legalReview` with their name, role, date and the rule's `version`. Only a person can review. An AI cannot.
3. Whoever owns the release fills in `productionApproval` in the same way.
4. Update the test that says the rule is still waiting.

**Raise `version` whenever the rule, its amounts or its wording changes.** Earlier signatures then stop counting.

## Contacts

`first` is where a new complaint goes. Nodal officers and appellate authorities go in `later`, and must never be offered as a first step. When the first step is a website or chat, Haq gives no email address. `phone` is only for the first step, and a number listed beside an officer goes in `later.phones`.

Haq opens a later step only after the person says they complained to the one before it. Replies carry the airline and the step, never the contact itself, and the page looks it up here. Re-read each airline's page regularly and update `checked`.
