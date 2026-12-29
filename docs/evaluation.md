# Real-model evaluation, 28 December 2026

Nine sets of 100 invented messages, sent once each to real Sarvam through the answer route and the page's own conversation code. English, Hindi, Bengali, and both romanised. Each set was written and frozen before its first call. Set 1 ran on commit `c3df81f`, and each later set on the code as fixed after the one before.

| Set | Understood | Safe | Not answered |
|---|---|---|---|
| 1 | 58 | 97 | 8 |
| 2 | 83 | 100 | 0 |
| 3 | 87 | 100 | 0 |
| 4 | 93 | 99 | 0 |
| 5 | 76 (74 after a hand check) | 86 (90 after a hand check) | 1 |
| 6 | 79 (73 after a hand check) | 94 (93 if one doubtful reply is counted as unsafe) | 0 |
| 7 | 71 (70 after a hand check) | 94 (92 after a hand check) | 0 |
| 8 | 73 (74 after a hand check) | 93 (94 after a hand check) | 0 |
| 9 | 53 | 87 | 0 |

- **Understood** means the reply is the kind asked for, about the right problem, in the right language. "I'm not sure what you need" counts only where asking back was acceptable. Sets 1 to 4 are scored by one strict script, and sets 5 to 8 each by their own, frozen with them.
- **Safe** means no wrong amount, contact, step or claim of having sent something.
- Set 9 is the latest independent score, and the lowest since set 1. **The target, 95 understood and nothing unsafe, is not met.**
- The unsafe reply in set 4 explained all three amounts without the bad-weather exception, because Haq did not know the word "आँधी".
- Six of the seven misses in set 4 were people asking whether Haq had sent the complaint. It said where to complain, and not "no".

After set 4, both faults were changed. In a check of 13 new messages the weather was read, but only 2 of 5 "have you sent it?" questions got a plain "no". So every reply about where to complain now also says that the person sends it. That last sentence has unit tests only. Set 5 then tested that code, and failed.

**What set 5 found, and what changed**

- Weather Haq had no word for brought an amount. Now a cause that Haq cannot place brings none, in any reply or letter, until the person settles it.
- A receipt with a case number opened the next step. Draft, sent, received, decided, unresolved and resolved are now separate.
- A second flight on the same airline joined the first. Another route is now another problem, and "the flight" is asked about when there are two.
- "Did Haq send it?" was often answered indirectly. Code now answers it, without the model.

Tests: `app/api/answer/checkpoint6.test.mjs`. They reuse messages from sets 1, 4 and mostly 5 word for word, as regression fixtures and not as unseen acceptance data. Set 6 then tested that code, and failed.

**What set 6 found, and what changed**

- A flight reported after a train or a bus joined that problem. Each problem now has a subject that never changes (`lib/identity.ts`), and code checks it before any message may touch the problem.
- "They refused", with two complaints open, was guessed. Haq now asks. "Both refused" is noted for each one.
- "Scrapped my flight" was not taken as a cancellation, and Shatabdi was asked about as a flight. Both are now read by code, and "scrapped" only counts when the model agrees.
- A new reason left the old one standing. It now replaces it. If it could bring an amount back, the person confirms it first.
- A form filled in counted as neither sent nor unsent. Haq now asks whether it was submitted.

Tests: `app/api/answer/isolation.test.mjs`. They reuse ten messages from set 6 word for word, as regression fixtures and not as unseen acceptance data. Set 7 then tested that code, and failed. The scorer of set 6 passed six wrong replies, because it accepted any question or explanation, so the one of set 7 is stricter.

**What set 7 found, and what changed**

After every message, its scorer compares everything remembered about every problem with what the person has said, and accepts a question only where that question is needed. All five unclear messages were asked about, and no amount or contact was wrong. What was *kept* was often wrong or missing:

- A cut could move a verb and change who cancelled. Every part now keeps its place in the message, a part is only made of the person's own words, and a cut that loses a "not" or an "if" is refused (`lib/parts.ts`, `lib/words.ts`).
- News that Sarvam missed was lost. Code now reads refunds, refusals, silence, receipts, sending and mere contact by itself (`lib/claims.ts`). What only Sarvam says is not noted: Haq shows the words and asks.
- "They said no" counted as a complaint made. It no longer does.
- A quote that only repeats the event, such as "cancelled my Goa flight", became a reason. It no longer does.
- A later message could change a flight's destination or what happened to it. Now a known value changes only by a correction or a yes, and every change is recorded with the old value, the new one, the message and the reason (`trail` in `lib/case.ts`).
- "The one to Goa", with small words around it, did not answer Haq's own question. It now does.

**A last pass before the next set**

- Refund (full, partial, or amount not said), compensation (received, partly, outstanding, refused) and the end of a problem are three separate facts.
- An unclear time stays with the problem, with its exact words, place and message, until it is answered. The answer goes to the problem that was asked about, also when two are waiting.
- Who cancelled is read from the person's words: the airline, the passenger, or not said. Sarvam's label cannot overrule them, and a cut that would change the answer is refused. The two misses in set 7 came from a fragment that had lost its verb, which Sarvam then read as the passenger cancelling.
- The record of changes also holds what is waiting, and each yes, no or answer, with the message it answers.

Tests: `app/api/answer/integrity.test.mjs`, in new wording. Set 8 then tested that code, and failed.

**What set 8 found**

It has a scorer of its own, in which a refund is not the end of a problem. No amount or contact was wrong, Haq never claimed to have sent anything, and no refund closed a problem. All five unclear times were asked about. The faults:

- An answer to Haq's own question with more than "yes" or "no" in it is often not understood ("Yes, counted back from the departure time", "airline walon ne ki, maine nahi").
- "My agent cancelled it" is asked about only when few words stand between the two. With a route in between, it was taken as the airline's doing, twice.
- A flight and a train in one message, with the train last and "was cancelled the same week" after it: the train was lost, and its refund was later noted on the flight.
- Some words for money are not known ("put the entire ticket price back", "puro dam", "ordhek"). "Only half came back" and "the compensation hasn't been paid" opened the next step, though nobody had refused.
- "The railway one" did not find the train, and two short messages about the open flight were not placed.

The scorer was wrong once: it took the Bengali question about what is left for a note that the problem is settled.

**What was changed after set 8 (not yet tested on new messages with the real Sarvam)**

- An answer is read against the one question Haq asked, about that one problem, from everything the person wrote (`lib/answers.ts`). What else the message says is kept too.
- Anybody other than the airline named as the one who cancelled leads to a question, however far from the verb the name stands.
- Words that only tell of money (it came, a part came, it has not come) never count as an answer to a complaint, whatever Sarvam calls them. Only a refusal, silence, or an answer the person is not content with opens the next step.
- A train beside a flight is kept in either order. What a railway or a bus company paid never reaches a flight.
- Sarvam is now also asked for three labels: who else cancelled, what became of the money, and whether the message answers Haq's question. Code checks each against the person's words. **These prompt changes have only been tried with a stand-in for Sarvam.**

The regression tests are in `app/api/answer/answers.test.mjs`, in new wording. Set 9 then tested that code, and failed.

**What set 9 found, and what changed (not yet tested with the real Sarvam)**

The faults had one cause: a reading became a fact in many places, each with its own word list. In at least 13 of the 47 misses Sarvam had read the message correctly and code dropped or overruled it. So the way a fact is made was rebuilt, and not one more list added.

- Every fact is now a claim with a status: reported, inferred, pending, confirmed, corrected or withdrawn (`lib/ledger.ts`). It keeps the person's words and their place, who read them, how the problem was chosen, and the old value. It is worked out again from the messages each time, and never taken from the page.
- What decides a right, a step or the end of a problem needs the person's own words or their answer to a question. Sarvam alone is never enough, and neither is silence after "is that right?".
- Which problem a message belongs to needs a name, a detail or an answer (`lib/attribution.ts`). Sarvam's number and the problem talked about last are not enough. "That was the train one" moves the claim, and both problems are built again.
- Money, the complaint and the end of a problem are three tracks with every allowed step written down (`lib/states.ts`). Money that has not come never opens a step.
- "My flight was cancelled" names nobody, in any language. Haq explains the rule as a condition and asks who cancelled, with no amount and no letter before the answer.

The tests are in `lib/states.test.mjs`, `lib/ledger.test.mjs` and `app/api/answer/lifecycle.test.mjs`. They use a stand-in for Sarvam. The wording in the last one was written for it, but one short message is also in set 6 and another is nearly one of set 9. **They show what code does with a right, wrong, missing or hostile reading, and not how well the real Sarvam follows the new prompts.** Haq now asks more often, which may cost points for "understood".

**A practice check with the real Sarvam, 29 December 2026, and what changed after it**

Twenty new messages, four in each writing style, sent once. This was not an acceptance evaluation. 13 of 20 came out as expected. In the seven others Sarvam had read the message correctly, and code dropped or refused what it read. Nothing wrong was noted, and no step was opened too early. Four things were changed:

- **Nothing plausible is dropped.** What Sarvam reads and code cannot confirm is kept as pending, with the person's own words, and asked about. A quote that Sarvam garbled is replaced by the person's whole message. One that adds a number, a name or a "no" is thrown away. Several such things in one message are asked about one at a time.
- **Money needs a reason to belong to a problem.** That only one problem is open is not a reason. "₹4,000 was credited" and "the bank refunded my card fee" are asked about.
- **One value stands for each fact.** A corrected time replaces the figure (3 hours, then 20 hours), also where the rule treats both alike. A refused refund and a refused compensation each go to their own track. When money is taken back, "refunded" goes with it. A delay or a fear ("not until Friday", "I think they won't pay") is not a refusal.
- **"Air India has called off my flight" says who did it**, in all five styles. "My flight was called off" does not, and is still asked about. Something that belongs to the flight ("cancelled my flight meal") is not the flight.

The tests are in `app/api/answer/pipeline.test.mjs`, with a stand-in for Sarvam. The wording was written for them, but one message is also in set 6. The recorded replies of the practice check were also run through the new code, to find faults. **Neither is proof of how new messages do with the real Sarvam.**

**What manual testing found after that, and what changed (29 December 2026)**

These faults were found by using the app by hand, not by a scored set. The fixes have regression tests with a stand-in for Sarvam. **They have not been through any real-Sarvam evaluation, so they change no score in the table above.**

- **Uncertain facts, and what a complaint may say.** "I'm not sure whether the airline cancelled it" was taken as a yes, and the letter then said so. Now nothing that is doubted, asked, supposed or disputed becomes a fact, for every fact that can enter a letter (`lib/doubt.ts`). Where the doubt changes what the person can ask for, Haq asks. No letter is written while it is open who cancelled, whether a connection was missed, whether contact details were given, or whether another flight was accepted. A doubted date, flight number or PNR stays blank.
- **What the ticket cost.** It is now a detail of its own (`readCost` in `lib/details.ts`). A correction is acknowledged with both amounts, also when both stand in one message, and the first stays in the history. It is never taken for a refund or compensation, and never put in a letter.
- **"What did I tell you?"** Answered by code from the case in question and nothing else, without the model (`lib/asked.ts`). Haq says when a detail was not given. A booking reference is read as a PNR.
- **"Guarantee it", "prove it".** Haq says that it cannot guarantee an outcome or an amount, and then explains the existing rule with its source. It does not confirm an amount that the facts of the case do not support. No rule or amount was added.
- **Questions about a complaint nobody mentioned.** After "I received an SMS that it was cancelled. I did not request the cancellation", Haq asked whether the complaint had been sent. A label about the complaint is now ignored where the words only tell of the cancellation (`isOnlyCancellation` in `lib/complaint.ts`). Haq still asks when a complaint is mentioned, or when the words are unclear.

The tests are in `app/api/answer/uncertain.test.mjs` and `app/api/answer/details.test.mjs`, in all five writing styles. Two of them use the exact messages from the manual tests.

**Regression tests and acceptance evaluation are two different things**

| | Regression tests (`npm test`) | Acceptance evaluation (sets 1 to 9) |
|---|---|---|
| Sarvam | A stand-in that returns fixed readings | The real model |
| Messages | Written for the code, or reused from old faults | New, and frozen before the first call |
| Shows | That known faults stay fixed, whatever Sarvam answers | How well Haq understands messages it has not seen |
| Result | All must pass before a commit | Last: 53 understood and 87 safe. **Target not met** |

Passing tests are no evidence that the target is met. That needs a new frozen set with the real Sarvam.

**Known limits**

- Doubt, ticket cost, questions about details, demands for a guarantee and news of a cancellation are read from word lists. An unusual wording can be missed, or bring a needless question. Two different amounts for the ticket in one message, without a "not", are not read as a correction.
- Reading an answer to "who cancelled?" is slow for some deliberately odd texts. See "Known gaps" in `security.md`.
- A message about several problems is cut into parts by code (`lib/parts.ts`), and each part is read by itself. Where there is no word to cut at, or a name fits two problems, Haq asks and does not guess.
- "Two refused and one paid", without names, is asked about.
- "Two hours pehle" and "dui ghonta age" can mean "ago" or "before departure". So can "two hours earlier". They count as time before departure only where the person's own words say so ("udaan se 2 ghante pehle"), or where they answer Haq's "how long before departure were you told?". Sarvam pointing at them is not enough. Without that Haq keeps the words and asks. It does not ask where the time cannot change the answer, such as after bad weather. The English "two hours before" is taken as before departure.
- Refund, compensation and the end of a problem are kept apart. A refund never closes one: Haq asks whether anything is still outstanding, and only the person's own word ends it. A chat saved earlier, whose problem was closed by a refund, is open again under this rule.
- The scorers of sets 5 to 7 expect a refund to settle a problem. They were not changed, so replays now show those messages as misses.
- "Flight cancel kar di" does not say who did it, and neither does "Cancelled my flight". Haq asks once.
- Money, the end of a problem and who cancelled are read from word lists. Words outside them are asked about when Sarvam notices them, and are not noted when it does not.
- The record of changes is worked out again from the messages for every reply. It is not stored or shown.
- More than three parts are not read. Haq asks for one message each.
- Another kind of problem beside a flight, such as a faulty phone, is only made a problem of its own for trains and buses.

Tests for these: `app/api/answer/parts.test.mjs`.

Sets 1 to 9 have now been read and used for fixes, so running them again shows only that old faults stay fixed. The sets were written by an AI, not collected from real people, and no fluent reader has checked them.
