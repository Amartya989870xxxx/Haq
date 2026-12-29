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

## Open issues

Recorded on 28 December 2026. None is solved by a passing test.

1. **The airline lists are not verified.** The names in `lib/details.ts` and `lib/register/contacts.ts` were entered by hand. Not all have been independently checked against an authoritative DGCA source. An airline wrongly in the Indian list would get an amount.
2. **The operating airline is not reliably identified.** On a shared flight, one airline can sell the ticket and another operate the flight. Haq takes the airline the person names as the operator unless they say otherwise.
3. **Four legal interpretations await human legal review.** They are marked in this file. Naming an amount only for listed airlines is a product-safety decision by the project owner. It is not legal approval of any rule.

## Haq Airline Beta

`HAQ_AIRLINE_BETA=on` on the server opens experimental answers about a cancelled flight while the rule is unsigned. It is off unless set to exactly `on`, and is the owner's decision to take a known risk. **It is not a legal review and not production approval.** `mayAnswer` stays closed, and `mayTryBeta` stops counting once the rule is signed.

Why it does less than the whole workflow: the last frozen evaluation scored 53 understood and 87 safe, against targets of 95 and 100. `lib/beta.ts` is the last step for every beta reply:

| Allowed, marked "Beta response" | Held back |
|---|---|
| What the rule says for one flight cancelled by the airline, with its source | Every compensation amount (the airline lists are not verified) |
| Questions about what is missing | A second problem in the same conversation, and every other domain |
| A draft of the first complaint, the airline's first contact, what to keep | News about complaints or money, and Nodal Officer, Appellate Authority and AirSewa letters |

These limits do not make understanding better. Haq can still misread a message.

## Signing a rule

1. The reviewer reads the official document, the rule in `rules.ts`, and the wording in `lib/answer.ts` and `lib/reply.ts` in all three languages.
2. Fill in `legalReview` with their name, role, date and the rule's `version`. Only a person can review. An AI cannot.
3. Whoever owns the release fills in `productionApproval` in the same way.
4. Update the test that says the rule is still waiting.

**Raise `version` whenever the rule, its amounts or its wording changes.** Earlier signatures then stop counting.

## When the rule applies

Before saying what is owed, Haq checks these in order (`stopFor` in `lib/reply.ts`). If one fails, it explains or asks, and writes no claim.

| Check | From | If not clear |
|---|---|---|
| The airline has already cancelled the flight itself | 2.8 | Asks yes or no. The model's label and the person's words must agree (`readEvent`) |
| The flight starts or ends in India | 1.1, 1.2 | Asks, unless both ends are in the list of places abroad. A name missing from both lists in `lib/places.ts` is never guessed |
| The dates are inside one version of the rule | Effective date | Asks for the dates (`ruleFor`) |
| The person has not accepted another flight | 3.3.2, "either" | Explains |

**Where the airline is from** (`originOf` in `lib/details.ts`) has three states. An airline missing from the lists is unknown, never foreign.

| State | When | What Haq says |
|---|---|---|
| Indian | In a list of Indian airlines | The amounts in 3.3.2 |
| Foreign | In the list of foreign airlines | The rule, without an amount: 3.6.1 allows its home country's rules or these amounts |
| Unknown | In neither list, or a name both kinds have used (AirAsia) | The rule, without an amount. Says it cannot verify the airline, and what would settle it: an Air Operator Certificate from DGCA, or another "operated by" name on the ticket |
| Not named | No airline was said, or two that are not both Indian | The rule, without an amount. Asks which airline operated the flight |

Only the lists decide. If the person says an unlisted airline is Indian or foreign, Haq notes it as their word, keeps it unknown and names no amount, in the answer or the letter. After "I don't know", it does not ask again. To give an amount for a new airline, check it against an official source and add it to a list.

If no route or date was given, the answer states them as a condition.

**Awaiting human legal review.** These are Haq's readings, not the DGCA's words. Nobody qualified has confirmed any of them:

1. After accepting an alternate flight, nothing more is claimed. *Awaiting human legal review.*
2. When the cancellation and the flight fall on different sides of a rule change, Haq does not choose. *Awaiting human legal review.*
3. A flight that neither starts nor ends in India is outside the rule, even with an Indian airline. *Awaiting human legal review.*
4. Foreign airlines are held to 3.3.1 to 3.3.4, with only the amount left open. *Awaiting human legal review.*

## Versions and dates

`FLIGHT_RULES` lists every version Haq holds, with dates from `sources.ts`. The date of the event picks the version, not the date it was reported. An unsigned version is never replaced by an older one. To add a version, add its source and rule, then its own wording: until then Haq shows "waiting".

Haq holds only Revision 4, in force since 15 February 2023. It does not answer for earlier flights.

**1 January 2027**, checked on 28 December 2026. No change to the flight rule was found, so nothing was added.

| Document | Starts | Applies to | In Haq |
|---|---|---|---|
| RBI/2026-27/167, banks' liability for fraudulent electronic transactions | Paragraph 3(2) | Transactions made on or after 1 January 2027, not complaints made after it | No: banking is not supported |
| Consumer Protection (E-Commerce) (Amendment) Rules, 2026 | In force from 1 January 2027, from the government's press release (PIB 2308759). The Gazette text is still unread | Not known until the Gazette is read | No: online shopping is not supported |

## Contacts

`first` is where a new complaint goes. Nodal officers and appellate authorities go in `later`, and must never be offered as a first step. When the first step is a website or chat, Haq gives no email address. `phone` is only for the first step, and a number listed beside an officer goes in `later.phones`.

Haq opens a later step only after the person says they complained to the one before it. Replies carry the airline and the step, never the contact itself, and the page looks it up here. Re-read each airline's page regularly and update `checked`.
