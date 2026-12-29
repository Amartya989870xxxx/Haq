// The reply to a message about a problem Haq has already explained. The latest message decides
// what comes back. Code picks every sentence from fixed wording. The model only labels what the
// person wants, and never writes a contact, an amount or a step.
import { aboutAirline, buildAnswer, CAPS, fillIn, SOURCE, WORDS, type Lang } from "./answer.ts";
import { DETAILS, eventSpan, factsOf, isCovered, openQuestion, readYesNo, type Case, type Doubt } from "./case.ts";
import type { CaseRecord } from "./case-record.ts";
import { asksDetails, asksOnlyDetails, demandsCertainty } from "./asked.ts";
import { amountsIn, rupees } from "./details.ts";
import { asksIfSettled } from "./complaint.ts";
import { saysUnsure } from "./doubt.ts";
import { indiaToday, isOneDay, longDate } from "./dates.ts";
import { normalize, type Facts } from "./facts.ts";
import { AIRLINES, contactFor, findAirline, STAGES, type Stage } from "./register/contacts.ts";
import { SOURCES } from "./register/sources.ts";
import { FLIGHT_CANCELLATION as RULE, ruleFor, statusOf, type Choice } from "./register/rules.ts";

export type Reply = {
  text: string[];
  steps?: string[];
  contact?: { airline: string | null; stage: Stage }; // the page looks the contact itself up in the register
  letter?: { text: string; stage: Stage; airline: string | null };
  source?: string; // when the reply says what the rule gives
  reviewed?: boolean;
};

const EN = {
  costNoted: (amount: string) => `I’ve noted that your ticket cost ${amount}.`,
  detail: { pnr: "PNR (booking reference)", ticketCost: "ticket cost", flightNumber: "flight number", airline: "airline", flightDate: "flight date" } as Record<string, string>,
  haveDetails: (list: string) => `You told me this about your case: ${list}.`,
  noDetails: (list: string) => `You haven’t told me this for this case: ${list}.`,
  twoDetails: (name: string, quotes: string) => `You gave me more than one ${name}: ${quotes}.`,
  noGuarantee: "I can’t guarantee an outcome or an amount. I can only show you the official rule and what it says for the facts you’ve told me. The airline or the authority decides.",
  notConfirmed: (amount: string) => `I can’t confirm ${amount} for this case from what you’ve told me.`,
  unused: (quotes: string) => `You weren’t sure about ${quotes}, so I haven’t used it.`,
  askFact: (quote: string) => `You wrote “${quote}”, but not for certain. Is it right? Reply yes or no. What you can ask for depends on it.`,
  added: "I’ve added that to your case.",
  kept: (quote: string) => `All right, I kept “${quote}”. Nothing has changed.`,
  about: (name: string) => `About “${name}”:`,
  same: "What the rule gives stays the same.",
  unclear: "I’m not sure what you need here. For this flight I can help with where to complain, the letter, what to do next, or why the rule applies. If this is a different problem, tell me what happened and with whom.",
  askAirline: (names: string) => `Which airline was it? I have checked contacts for ${names}. If it was another one, write its name.`,
  askComplained: (name: string) => `Did you already complain to ${name} through its customer care or website, and not only at the airport? Reply yes or no. The next step is only for complaints the airline has already seen.`,
  theAirline: "the airline",
  noContact: "I have no confirmed contact for that airline, so I won’t guess. Take it only from the airline’s own website or app, or from your ticket. A number found by searching may be fake.",
  start: (name: string) => `A complaint to ${name} starts here.`,
  after: "If its answer does not solve the problem, or no answer comes, tell me. The Nodal Officer comes after this step, not before it.",
  nodal: (name: string) => `You have already complained to ${name}, so the next step is its Nodal Officer.`,
  appellate: (name: string) => `The Nodal Officer did not solve it, so the next step is the Appellate Authority of ${name}.`,
  airsewa: "The airline’s own steps did not solve it. The next step is AirSewa, the government’s portal for air passengers.",
  noOfficer: (name: string) => `I found no Nodal Officer on the website of ${name}. The next step I can confirm is AirSewa, the government’s portal for air passengers.`,
  reference: "Give the case or reference number from your first complaint.",
  noDeadline: "I have no confirmed time limit for the airline’s reply, so I won’t give you one.",
  yourself: "You send it yourself. Haq does not.",
  youSent: "Haq has not sent anything. It only prepares drafts and does not submit complaints for you. You told me that you have complained yourself. I can’t see whether it arrived, so look for a confirmation from the airline.",
  youHeard: "Haq has not sent anything. It only prepares drafts and does not submit complaints for you. You sent the complaint yourself, and you told me that it was received.",
  oneAtATime: "Your message is about more than one problem, and I can’t tell which part belongs to which. I haven’t noted anything yet. Please write one message for each, with the airline and the route.",
  notNoted: (quote: string) => `I couldn’t tell what “${quote}” means for a complaint, so I haven’t noted it. Tell me in a message of its own.`,
  several: "You can also reply with several numbers, such as 1 and 2.",
  notedOther: "I’ve noted that for this complaint.",
  askSubmitted: "I’ve noted that you filled in the form. Filling it in is not the same as submitting it. Did you also submit it? Reply yes or no.",
  cannotSettle: "Haq can’t settle a complaint either. Only the company, or the authority you complain to, can do that.",
  bothNext: "I’ve kept these as separate complaints. Tell me which one you want the next step or a letter for.",
  notSent: "No. Haq has not sent anything or contacted anyone. It only prepares drafts and does not submit complaints for you. You send the complaint yourself.",
  draft: "This is only a draft. Haq has not sent it to anyone.",
  letter: { first: "Here is your letter, with what you have told me so far.", nodal: "Here is a letter to the Nodal Officer.", appellate: "Here is a letter to the Appellate Authority.", airsewa: "Here is the text for your AirSewa complaint." },
  wrote: (quote: string) => `You wrote “${quote}”.`,
  bands: (first: string, second: string, third: string) => `The rule sets the limit by how long the flight was meant to take: ₹${first} for up to 1 hour, ₹${second} for more than 1 and up to 2 hours, and ₹${third} for longer flights.`,
  order: "Each step is for what the one before it did not solve.",
  orderSteps: ["The airline’s customer care. Keep the case or reference number.", "The airline’s Nodal Officer, if you are not satisfied with that answer.", "The airline’s Appellate Authority, if the Nodal Officer does not solve it.", "AirSewa, the government’s portal for air passengers, if the airline does not solve it."],
  evidence: "Keep these. Send copies, not the originals.",
  proofTicket: "Your ticket or booking confirmation, with the PNR.",
  proofNotice: "The message or email about the cancellation, showing the date and time you got it.",
  proofConnection: "The ticket for the connecting flight, showing whether it has the same ticket number.",
  proofContact: "Anything that shows whether you gave a phone number or email when booking.",
  proofCause: "Anything the airline said or wrote about the reason.",
  proofComplaint: "Your complaint, its case or reference number, and every reply.",
  begin: "The first step is a complaint to the airline itself.",
  beginSteps: ["Fill in the letter and send it to the airline’s customer care.", "Keep the case or reference number, your ticket and the cancellation message.", "If the airline refuses or does not answer, tell me. I’ll give you the next step."],
  complained: "I’ve noted that you have complained to the airline.",
  notSentYet: "I’ve noted that you have not sent the complaint yet.",
  acknowledged: "I’ve noted that your complaint has been received. That is not a decision yet, so you can wait for the answer.",
  decided: "I’ve noted that a decision has come. Tell me what it says: did the airline refuse, offer something, or settle it? The next step is only for a problem that is not solved.",
  unsolved: "I’ve noted that the airline’s answer did not solve the problem.",
  waiting: "Keep the case or reference number and every reply. If the airline refuses, or you are not satisfied, tell me and I’ll give you the next step.",
  refused: "I’ve noted that the airline refused.",
  noReply: "I’ve noted that the airline has not replied.",
  offeredFlight: "I’ve noted that the airline offered another flight.",
  beforeAccepting: "Ask for the new flight’s details in writing before you accept. I can’t yet say what you could still ask for after accepting it.",
  accepted: (quote: string) => `You wrote “${quote}”. The rule gives either an alternate flight that you accept, or a full ticket refund plus compensation. So after taking the other flight, I can’t say that a refund or compensation is also due, and I won’t write a claim for them. If you did not accept that flight, tell me.`,
  offeredRefund: "I’ve noted that the airline offered a refund.",
  checkRefund: "Ask the airline to confirm in writing how much it will pay and when.",
  resolved: "Good, I’ve noted that this is settled. Keep the papers for now. If something is still missing, tell me here.",
  refund: { full: "I’ve noted that the full refund has reached you.", partial: "I’ve noted that part of the refund has reached you.", received: "I’ve noted that money has reached you.", outstanding: "I’ve noted that the refund has not reached you.", promised: "I’ve noted that a refund was promised. It has not reached you yet.", refused: "I’ve noted that the refund was refused." } as Record<string, string>,
  compensation: { full: "I’ve noted that the full compensation has reached you.", received: "I’ve noted that compensation has reached you.", partial: "I’ve noted that part of the compensation has reached you.", outstanding: "I’ve noted that compensation has not reached you.", refused: "I’ve noted that compensation was refused.", promised: "I’ve noted that compensation was promised. It has not reached you yet." } as Record<string, string>,
  askOutstanding: "That alone does not close this case. Is anything you asked for still outstanding? Reply yes or no. Only if you reply “no” will I note it as settled.",
  staysOpen: "This case stays open. Tell me what is still missing, or ask for the next step or a letter. If the airline refused the rest, tell me that too.",
  tellWhenOver: "This case stays open. Tell me when nothing is outstanding any more.",
  letterMoney: { full: "I have received the full refund.", partial: "I have received only part of the refund.", received: "I have received a payment.", compensation: "I have received compensation." } as Record<string, string>,
  contacted: "I’ve noted that you were in touch with the airline. That alone is not a complaint.",
  notThat: "All right, I haven’t noted that. Tell me in other words what happened with the complaint.",
  askNotice: (quote: string) => `You wrote “${quote}”. Is that how long before departure you were told? Reply yes or no. The amount depends on it.`,
  askTime: (quote: string) => `All right, I won’t use “${quote}” as the time before departure. How long before departure were you told? For example: “5 hours before departure”. If you don’t know, that is fine.`,
  noticeWaits: (quote: string) => `I have kept “${quote}”, but have not used it: I still need to know whether that was before departure. Write it with this flight’s name.`,
  askLater: "I have one more question about this one. Write its name when you want to go on with it.",
  askNext: (quote: string) => `I will also ask you about “${quote}”. I haven’t noted that yet.`,
  askStatus: (quote: string, meaning: string) => `You wrote “${quote}”. Does that mean ${meaning}? Reply yes or no. I haven’t noted it yet.`,
  meaning: { complained: "that you have sent the complaint yourself", refused: "that they refused", no_reply: "that they have not replied", unsolved: "that their answer did not solve the problem", decided: "that their decision has come", resolved: "that this is settled and nothing is outstanding", refunded: "that money has reached you" } as Partial<Record<string, string>>,
  // The same question about money: which kind, and what became of it.
  moneyMeaning: {
    refund: { full: "that the full refund has reached you", partial: "that only part of the refund has reached you", received: "that money for this problem has reached you", not_received: "that the refund has not reached you", promised: "that a refund was promised, but has not reached you yet", refused: "that they refused to refund you" },
    compensation: { full: "that the full compensation has reached you", partial: "that only part of the compensation has reached you", received: "that compensation has reached you", not_received: "that the compensation has not reached you", promised: "that compensation was promised, but has not reached you yet", refused: "that they refused to pay compensation" },
  } as Record<string, Record<string, string>>,
  movedTo: (from: string, to: string) => `I’ve moved that from “${from}” to “${to}”. It no longer counts for the first one.`,
  before: (name: string) => `I have already complained to ${name}. My case or reference number is [case or reference number].`,
  beforeNodal: "I then wrote to the Nodal Officer, but the problem was not solved.",
  beforeAppellate: "I also wrote to the Appellate Authority, but the problem was not solved.",
  outcome: { refused: "The airline refused my request.", no_reply: "I have not received a reply.", unsolved: "The answer I received did not solve the problem." },
  please: { nodal: "Please review this complaint as the Nodal Officer and answer me in writing.", appellate: "Please treat this as my appeal and answer me in writing." },
  end: (rule: string, name: string) => `This request is under ${rule}.\n\nThank you,\n${name}`,
  name: "[name]",
};

// REVIEW: the Hindi below has not been checked by a fluent reader. See docs/translation-review.md.
const HI: typeof EN = {
  costNoted: (amount) => `मैंने लिख लिया है कि आपका टिकट ${amount} का था।`,
  detail: { pnr: "PNR (बुकिंग रेफरेंस)", ticketCost: "टिकट की कीमत", flightNumber: "फ्लाइट नंबर", airline: "एयरलाइन", flightDate: "फ्लाइट की तारीख" },
  haveDetails: (list) => `आपने इस मामले के बारे में मुझे यह बताया है: ${list}।`,
  noDetails: (list) => `आपने इस मामले में मुझे यह नहीं बताया है: ${list}।`,
  twoDetails: (name, quotes) => `आपने ${name} के लिए एक से ज़्यादा जानकारी दी है: ${quotes}।`,
  noGuarantee: "मैं किसी नतीजे या रकम की गारंटी नहीं दे सकता। मैं सिर्फ़ आधिकारिक नियम दिखा सकता हूँ और यह कि आपकी बताई बातों पर वह क्या कहता है। फ़ैसला एयरलाइन या प्राधिकरण करता है।",
  notConfirmed: (amount) => `आपने जो बताया है, उससे मैं इस मामले में ${amount} की पुष्टि नहीं कर सकता।`,
  unused: (quotes) => `${quotes} के बारे में आप पक्के नहीं थे, इसलिए मैंने इसका इस्तेमाल नहीं किया।`,
  askFact: (quote) => `आपने लिखा “${quote}”, पर पक्का नहीं कहा। क्या यह सही है? हाँ या नहीं लिखें। आप क्या माँग सकते हैं, यह इस पर निर्भर है।`,
  added: "मैंने यह आपके मामले में जोड़ दिया है।",
  kept: (quote) => `ठीक है, मैंने “${quote}” ही रखा है। कुछ नहीं बदला।`,
  about: (name) => `“${name}” के बारे में:`,
  same: "नियम से जो मिलता है, वह वही रहता है।",
  unclear: "मुझे पक्का समझ नहीं आया कि आपको क्या चाहिए। इस फ्लाइट के लिए मैं बता सकता हूँ: शिकायत कहाँ करें, पत्र, आगे क्या करें, या यह नियम क्यों लागू है। अगर यह कोई दूसरी समस्या है, तो बताएँ कि क्या हुआ और किसके साथ।",
  askAirline: (names) => `कौन सी एयरलाइन थी? मेरे पास इनके जाँचे हुए संपर्क हैं: ${names}। कोई और हो तो उसका नाम लिखें।`,
  askComplained: (name) => `क्या आप ${name} के कस्टमर केयर या वेबसाइट पर पहले ही शिकायत कर चुके हैं, सिर्फ़ एयरपोर्ट पर नहीं? हाँ या नहीं लिखें। अगला कदम सिर्फ़ उन शिकायतों के लिए है जो एयरलाइन पहले देख चुकी है।`,
  theAirline: "एयरलाइन",
  noContact: "इस एयरलाइन का पक्का संपर्क मेरे पास नहीं है, इसलिए मैं अंदाज़ा नहीं लगाऊँगा। संपर्क सिर्फ़ एयरलाइन की अपनी वेबसाइट, ऐप या अपने टिकट से लें। सर्च में मिला नंबर नकली हो सकता है।",
  start: (name) => `${name} से शिकायत यहाँ से शुरू होती है।`,
  after: "अगर जवाब से समस्या हल न हो, या जवाब न आए, तो मुझे बताएँ। नोडल ऑफिसर इस कदम के बाद आता है, पहले नहीं।",
  nodal: (name) => `आप ${name} से पहले ही शिकायत कर चुके हैं, इसलिए अगला कदम उसका नोडल ऑफिसर है।`,
  appellate: (name) => `नोडल ऑफिसर से हल नहीं हुआ, इसलिए अगला कदम ${name} की अपीलेट अथॉरिटी है।`,
  airsewa: "एयरलाइन के अपने कदमों से हल नहीं हुआ। अगला कदम AirSewa है, हवाई यात्रियों के लिए सरकार का पोर्टल।",
  noOfficer: (name) => `${name} की वेबसाइट पर मुझे नोडल ऑफिसर नहीं मिला। अगला पक्का कदम AirSewa है, हवाई यात्रियों के लिए सरकार का पोर्टल।`,
  reference: "अपनी पहली शिकायत का केस या रेफ़रेंस नंबर ज़रूर दें।",
  noDeadline: "एयरलाइन के जवाब की कोई पक्की समय सीमा मेरे पास नहीं है, इसलिए मैं नहीं बताऊँगा।",
  yourself: "इसे आप खुद भेजते हैं, हक़ नहीं भेजता।",
  youSent: "हक़ ने कुछ नहीं भेजा है। वह सिर्फ़ ड्राफ़्ट तैयार करता है, आपकी तरफ़ से शिकायत जमा नहीं करता। आपने बताया था कि शिकायत आपने खुद की है। वह पहुँची या नहीं, यह मैं नहीं देख सकता, इसलिए एयरलाइन की पुष्टि देखें।",
  youHeard: "हक़ ने कुछ नहीं भेजा है। वह सिर्फ़ ड्राफ़्ट तैयार करता है, आपकी तरफ़ से शिकायत जमा नहीं करता। शिकायत आपने खुद भेजी है, और आपने बताया था कि वह मिल गई है।",
  oneAtATime: "आपका मैसेज एक से ज़्यादा समस्याओं के बारे में है, और मैं नहीं बता सकता कि कौन सी बात किस समस्या की है। मैंने अभी कुछ नहीं लिखा है। हर समस्या के लिए अलग मैसेज लिखें, एयरलाइन और रूट के साथ।",
  notNoted: (quote) => `मैं समझ नहीं पाया कि “${quote}” का शिकायत के लिए क्या मतलब है, इसलिए मैंने इसे नहीं लिखा है। इसे अलग मैसेज में बताएँ।`,
  several: "आप एक से ज़्यादा नंबर भी लिख सकते हैं, जैसे 1 और 2।",
  notedOther: "मैंने इस शिकायत के लिए यह लिख लिया है।",
  askSubmitted: "मैंने लिख लिया है कि आपने फ़ॉर्म भरा है। फ़ॉर्म भरना और उसे जमा करना एक बात नहीं है। क्या आपने उसे जमा भी किया? हाँ या नहीं लिखें।",
  cannotSettle: "हक़ शिकायत का निपटारा भी नहीं कर सकता। यह सिर्फ़ कंपनी, या वह प्राधिकरण कर सकता है जिससे आप शिकायत करते हैं।",
  bothNext: "मैंने इन्हें अलग-अलग शिकायतों के रूप में रखा है। बताएँ कि अगला कदम या चिट्ठी किसके लिए चाहिए।",
  notSent: "नहीं। हक़ ने न कुछ भेजा है, न किसी से संपर्क किया है। वह सिर्फ़ ड्राफ़्ट तैयार करता है, आपकी तरफ़ से शिकायत जमा नहीं करता। शिकायत आपको खुद भेजनी होती है।",
  draft: "यह सिर्फ़ ड्राफ़्ट है। हक़ ने इसे किसी को नहीं भेजा है।",
  letter: { first: "यह रहा आपका पत्र, अब तक आपकी बताई बातों के साथ।", nodal: "यह रहा नोडल ऑफिसर के नाम पत्र।", appellate: "यह रहा अपीलेट अथॉरिटी के नाम पत्र।", airsewa: "यह रहा आपकी AirSewa शिकायत का मज़मून।" },
  wrote: (quote) => `आपने लिखा था “${quote}”।`,
  bands: (first, second, third) => `नियम में सीमा इस पर तय है कि फ्लाइट कितने समय की थी: 1 घंटे तक ₹${first}, 1 से ज़्यादा और 2 घंटे तक ₹${second}, और उससे लंबी फ्लाइट पर ₹${third}।`,
  order: "हर कदम उस बात के लिए है जो पिछले कदम से हल नहीं हुई।",
  orderSteps: ["एयरलाइन का कस्टमर केयर। केस या रेफ़रेंस नंबर संभालकर रखें।", "एयरलाइन का नोडल ऑफिसर, अगर उस जवाब से आप संतुष्ट न हों।", "एयरलाइन की अपीलेट अथॉरिटी, अगर नोडल ऑफिसर से हल न हो।", "AirSewa, हवाई यात्रियों के लिए सरकार का पोर्टल, अगर एयरलाइन हल न करे।"],
  evidence: "ये चीज़ें संभालकर रखें। कॉपी भेजें, असली नहीं।",
  proofTicket: "आपका टिकट या बुकिंग की पुष्टि, जिसमें PNR हो।",
  proofNotice: "फ्लाइट रद्द होने का मैसेज या ईमेल, जिसमें मिलने की तारीख और समय दिखे।",
  proofConnection: "कनेक्टिंग फ्लाइट का टिकट, जिससे दिखे कि टिकट नंबर वही है या नहीं।",
  proofContact: "ऐसा कुछ भी जिससे दिखे कि बुकिंग में फोन नंबर या ईमेल दिया था या नहीं।",
  proofCause: "एयरलाइन ने वजह के बारे में जो कहा या लिखा।",
  proofComplaint: "आपकी शिकायत, उसका केस या रेफ़रेंस नंबर, और हर जवाब।",
  begin: "पहला कदम खुद एयरलाइन से शिकायत करना है।",
  beginSteps: ["पत्र भरें और एयरलाइन के कस्टमर केयर को भेजें।", "केस या रेफ़रेंस नंबर, टिकट और रद्द होने का मैसेज संभालकर रखें।", "एयरलाइन मना करे या जवाब न दे तो मुझे बताएँ। मैं अगला कदम बताऊँगा।"],
  complained: "मैंने लिख लिया है कि आप एयरलाइन से शिकायत कर चुके हैं।",
  notSentYet: "मैंने लिख लिया है कि आपने शिकायत अभी नहीं भेजी है।",
  acknowledged: "मैंने लिख लिया है कि आपकी शिकायत मिल गई है। यह अभी फ़ैसला नहीं है, इसलिए आप जवाब का इंतज़ार कर सकते हैं।",
  decided: "मैंने लिख लिया है कि फ़ैसला आ गया है। उसमें क्या लिखा है, बताएँ: एयरलाइन ने मना किया, कुछ देने को कहा, या मामला सुलझा दिया? अगला कदम सिर्फ़ उस समस्या के लिए है जो हल नहीं हुई।",
  unsolved: "मैंने लिख लिया है कि एयरलाइन के जवाब से समस्या हल नहीं हुई।",
  waiting: "केस या रेफ़रेंस नंबर और हर जवाब संभालकर रखें। एयरलाइन मना करे या आप संतुष्ट न हों, तो मुझे बताएँ। मैं अगला कदम बताऊँगा।",
  refused: "मैंने लिख लिया है कि एयरलाइन ने मना कर दिया।",
  noReply: "मैंने लिख लिया है कि एयरलाइन ने जवाब नहीं दिया।",
  offeredFlight: "मैंने लिख लिया है कि एयरलाइन ने दूसरी फ्लाइट की पेशकश की है।",
  beforeAccepting: "मानने से पहले नई फ्लाइट की जानकारी लिखित में माँगें। उसे मान लेने के बाद आप और क्या माँग सकते हैं, यह मैं अभी नहीं बता सकता।",
  accepted: (quote) => `आपने लिखा था “${quote}”। नियम में या तो आपकी मंज़ूरी वाली दूसरी फ्लाइट है, या टिकट का पूरा रिफंड और साथ में मुआवज़ा। इसलिए दूसरी फ्लाइट ले लेने के बाद मैं यह नहीं कह सकता कि रिफंड या मुआवज़ा भी बनता है, और उनके लिए दावा नहीं लिखूँगा। अगर आपने वह फ्लाइट नहीं मानी थी, तो मुझे बताएँ।`,
  offeredRefund: "मैंने लिख लिया है कि एयरलाइन ने रिफंड की पेशकश की है।",
  checkRefund: "एयरलाइन से लिखित में पूछें कि वह कितनी रकम और कब देगी।",
  resolved: "अच्छा, मैंने लिख लिया है कि यह मामला सुलझ गया। कागज़ अभी संभालकर रखें। कुछ बाकी हो तो यहीं बताएँ।",
  refund: { full: "मैंने लिख लिया है कि पूरा रिफंड आपको मिल गया है।", partial: "मैंने लिख लिया है कि रिफंड का एक हिस्सा आपको मिला है।", received: "मैंने लिख लिया है कि पैसे आपको मिल गए हैं।", outstanding: "मैंने लिख लिया है कि रिफंड आपको नहीं मिला है।", promised: "मैंने लिख लिया है कि रिफंड देने का वादा किया गया है। वह आपको अभी नहीं मिला है।", refused: "मैंने लिख लिया है कि रिफंड देने से मना कर दिया गया।" },
  compensation: { full: "मैंने लिख लिया है कि पूरा मुआवज़ा आपको मिल गया है।", received: "मैंने लिख लिया है कि मुआवज़ा आपको मिल गया है।", partial: "मैंने लिख लिया है कि मुआवज़े का एक हिस्सा आपको मिला है।", outstanding: "मैंने लिख लिया है कि मुआवज़ा आपको नहीं मिला है।", refused: "मैंने लिख लिया है कि मुआवज़ा देने से मना कर दिया गया।", promised: "मैंने लिख लिया है कि मुआवज़ा देने का वादा किया गया है। वह आपको अभी नहीं मिला है।" },
  askOutstanding: "सिर्फ़ इससे यह मामला बंद नहीं होता। आपने जो माँगा था, क्या उसमें से कुछ अभी बाकी है? हाँ या नहीं लिखें। “नहीं” लिखने पर ही मैं इसे सुलझा हुआ लिखूँगा।",
  staysOpen: "यह मामला खुला रहेगा। बताएँ कि क्या अभी नहीं मिला है, या अगला कदम या पत्र माँगें। अगर एयरलाइन ने बाकी देने से मना किया है, तो वह भी बताएँ।",
  tellWhenOver: "यह मामला खुला रहेगा। जब कुछ बाकी न रहे, तब बताएँ।",
  letterMoney: { full: "मुझे पूरा रिफंड मिल चुका है।", partial: "मुझे रिफंड का सिर्फ़ एक हिस्सा मिला है।", received: "मुझे कुछ भुगतान मिला है।", compensation: "मुझे मुआवज़ा मिला है।" },
  contacted: "मैंने लिख लिया है कि आपने एयरलाइन से संपर्क किया था। सिर्फ़ इतने से शिकायत दर्ज नहीं होती।",
  notThat: "ठीक है, मैंने यह नहीं लिखा है। शिकायत का क्या हुआ, दूसरे शब्दों में बताएँ।",
  askNotice: (quote) => `आपने लिखा “${quote}”। क्या आपको उड़ान से इतना पहले बताया गया था? हाँ या नहीं लिखें। रकम इसी पर निर्भर है।`,
  askTime: (quote) => `ठीक है, मैं “${quote}” को उड़ान से पहले का समय नहीं मानूँगा। आपको उड़ान से कितनी देर पहले बताया गया था? जैसे: “उड़ान से 5 घंटे पहले”। पता न हो, तो कोई बात नहीं।`,
  noticeWaits: (quote) => `मैंने “${quote}” संभालकर रखा है, पर इस्तेमाल नहीं किया है: यह जानना बाकी है कि यह उड़ान से पहले का समय था या नहीं। इस फ्लाइट के नाम के साथ लिखें।`,
  askLater: "इसके बारे में मेरा एक सवाल बाकी है। जब इस पर आगे बढ़ना हो, तो इसका नाम लिखें।",
  askNext: (quote) => `“${quote}” के बारे में भी मैं आपसे पूछूँगा। मैंने इसे अभी नहीं लिखा है।`,
  askStatus: (quote, meaning) => `आपने लिखा “${quote}”। क्या इसका मतलब है कि ${meaning}? हाँ या नहीं लिखें। मैंने इसे अभी नहीं लिखा है।`,
  meaning: { complained: "आपने शिकायत खुद भेज दी है", refused: "उन्होंने मना कर दिया", no_reply: "उन्होंने जवाब नहीं दिया", unsolved: "उनके जवाब से समस्या हल नहीं हुई", decided: "उनका फ़ैसला आ गया है", resolved: "यह मामला सुलझ गया है और कुछ बाकी नहीं है", refunded: "पैसे आपको मिल गए हैं" },
  moneyMeaning: {
    refund: { full: "पूरा रिफंड आपको मिल गया है", partial: "रिफंड का सिर्फ़ एक हिस्सा आपको मिला है", received: "इस मामले के पैसे आपको मिल गए हैं", not_received: "रिफंड आपको नहीं मिला है", promised: "रिफंड देने का वादा किया गया है, पर वह अभी नहीं मिला है", refused: "रिफंड देने से मना कर दिया गया है" },
    compensation: { full: "पूरा मुआवज़ा आपको मिल गया है", partial: "मुआवज़े का सिर्फ़ एक हिस्सा आपको मिला है", received: "मुआवज़ा आपको मिल गया है", not_received: "मुआवज़ा आपको नहीं मिला है", promised: "मुआवज़ा देने का वादा किया गया है, पर वह अभी नहीं मिला है", refused: "मुआवज़ा देने से मना कर दिया गया है" },
  },
  movedTo: (from, to) => `मैंने वह बात “${from}” से हटाकर “${to}” में लिख दी है। पहले वाले में अब वह नहीं गिनी जाएगी।`,
  before: (name) => `मैं ${name} से पहले ही शिकायत कर चुका/चुकी हूँ। मेरा केस या रेफ़रेंस नंबर [केस या रेफ़रेंस नंबर] है।`,
  beforeNodal: "फिर मैंने नोडल ऑफिसर को लिखा, पर समस्या हल नहीं हुई।",
  beforeAppellate: "मैंने अपीलेट अथॉरिटी को भी लिखा, पर समस्या हल नहीं हुई।",
  outcome: { refused: "एयरलाइन ने मेरा अनुरोध मना कर दिया।", no_reply: "मुझे कोई जवाब नहीं मिला है।", unsolved: "जो जवाब मिला, उससे समस्या हल नहीं हुई।" },
  please: { nodal: "कृपया नोडल ऑफिसर के रूप में इस शिकायत पर विचार करें और मुझे लिखित में जवाब दें।", appellate: "कृपया इसे मेरी अपील मानें और मुझे लिखित में जवाब दें।" },
  end: (rule, name) => `यह अनुरोध इस नियम के तहत है: ${rule}।\n\nधन्यवाद,\n${name}`,
  name: "[नाम]",
};

// REVIEW: the Bengali below has not been checked by a fluent reader. See docs/translation-review.md.
const BN: typeof EN = {
  costNoted: (amount) => `আমি লিখে রাখলাম যে আপনার টিকিটের দাম ছিল ${amount}।`,
  detail: { pnr: "PNR (বুকিং রেফারেন্স)", ticketCost: "টিকিটের দাম", flightNumber: "ফ্লাইট নম্বর", airline: "এয়ারলাইন", flightDate: "ফ্লাইটের তারিখ" },
  haveDetails: (list) => `এই বিষয়ে আপনি আমাকে এটি জানিয়েছেন: ${list}।`,
  noDetails: (list) => `এই বিষয়ে আপনি আমাকে এটি জানাননি: ${list}।`,
  twoDetails: (name, quotes) => `${name} হিসেবে আপনি একের বেশি তথ্য দিয়েছেন: ${quotes}।`,
  noGuarantee: "আমি কোনো ফলাফল বা টাকার গ্যারান্টি দিতে পারি না। আমি শুধু সরকারি নিয়মটি দেখাতে পারি, আর আপনার জানানো তথ্য অনুযায়ী সেটি কী বলে। সিদ্ধান্ত নেয় এয়ারলাইন বা কর্তৃপক্ষ।",
  notConfirmed: (amount) => `আপনি যা জানিয়েছেন, তা থেকে এই বিষয়ে ${amount} আমি নিশ্চিত করতে পারি না।`,
  unused: (quotes) => `${quotes} নিয়ে আপনি নিশ্চিত ছিলেন না, তাই আমি এটি ব্যবহার করিনি।`,
  askFact: (quote) => `আপনি লিখেছেন “${quote}”, কিন্তু নিশ্চিত করে বলেননি। এটি কি ঠিক? হ্যাঁ বা না লিখুন। আপনি কী চাইতে পারেন, তা এর উপর নির্ভর করে।`,
  added: "আমি এটি আপনার বিষয়টিতে যোগ করেছি।",
  kept: (quote) => `ঠিক আছে, আমি “${quote}” রেখেছি। কিছু বদলায়নি।`,
  about: (name) => `“${name}” বিষয়ে:`,
  same: "নিয়মে যা পাওয়া যায়, তা একই থাকে।",
  unclear: "আপনার কী দরকার, আমি নিশ্চিত নই। এই ফ্লাইটের জন্য আমি বলতে পারি: কোথায় অভিযোগ করবেন, চিঠি, এরপর কী করবেন, বা নিয়মটি কেন খাটে। এটি অন্য সমস্যা হলে, কী হয়েছে আর কার সঙ্গে, তা বলুন।",
  askAirline: (names) => `কোন এয়ারলাইন ছিল? আমার কাছে এদের যাচাই করা যোগাযোগ আছে: ${names}। অন্য কোনোটি হলে তার নাম লিখুন।`,
  askComplained: (name) => `আপনি কি ${name}-এর কাস্টমার কেয়ার বা ওয়েবসাইটে আগেই অভিযোগ করেছেন, শুধু বিমানবন্দরে নয়? হ্যাঁ বা না লিখুন। পরের ধাপ শুধু সেই অভিযোগের জন্য যা এয়ারলাইন আগে দেখেছে।`,
  theAirline: "এয়ারলাইন",
  noContact: "এই এয়ারলাইনের নিশ্চিত যোগাযোগ আমার কাছে নেই, তাই আমি আন্দাজ করব না। যোগাযোগ শুধু এয়ারলাইনের নিজের ওয়েবসাইট, অ্যাপ বা আপনার টিকিট থেকে নিন। খুঁজে পাওয়া নম্বর নকল হতে পারে।",
  start: (name) => `${name}-এর কাছে অভিযোগ এখান থেকে শুরু হয়।`,
  after: "উত্তরে সমস্যার সমাধান না হলে, বা উত্তর না এলে, আমাকে জানান। নোডাল অফিসার এই ধাপের পরে, আগে নয়।",
  nodal: (name) => `আপনি ${name}-এর কাছে আগেই অভিযোগ করেছেন, তাই পরের ধাপ তাদের নোডাল অফিসার।`,
  appellate: (name) => `নোডাল অফিসার সমাধান করেননি, তাই পরের ধাপ ${name}-এর অ্যাপিলেট অথরিটি।`,
  airsewa: "এয়ারলাইনের নিজের ধাপগুলিতে সমাধান হয়নি। পরের ধাপ AirSewa, বিমানযাত্রীদের জন্য সরকারি পোর্টাল।",
  noOfficer: (name) => `${name}-এর ওয়েবসাইটে আমি নোডাল অফিসার পাইনি। পরের নিশ্চিত ধাপ AirSewa, বিমানযাত্রীদের জন্য সরকারি পোর্টাল।`,
  reference: "আপনার প্রথম অভিযোগের কেস বা রেফারেন্স নম্বর দিন।",
  noDeadline: "এয়ারলাইনের উত্তরের কোনো নিশ্চিত সময়সীমা আমার কাছে নেই, তাই আমি বলব না।",
  yourself: "এটি আপনি নিজেই পাঠান, হক পাঠায় না।",
  youSent: "হক কিছু পাঠায়নি। হক শুধু ড্রাফ্ট তৈরি করে, আপনার হয়ে অভিযোগ জমা দেয় না। আপনি জানিয়েছিলেন যে অভিযোগ আপনি নিজেই করেছেন। তা পৌঁছেছে কি না আমি দেখতে পাই না, তাই এয়ারলাইনের কাছ থেকে নিশ্চিতকরণ দেখুন।",
  youHeard: "হক কিছু পাঠায়নি। হক শুধু ড্রাফ্ট তৈরি করে, আপনার হয়ে অভিযোগ জমা দেয় না। অভিযোগ আপনি নিজেই পাঠিয়েছেন, আর জানিয়েছিলেন যে তা পাওয়া গেছে।",
  oneAtATime: "আপনার মেসেজটি একাধিক সমস্যা নিয়ে, আর কোন কথাটি কোন সমস্যার তা আমি বুঝতে পারছি না। আমি এখনও কিছু লিখে রাখিনি। প্রতিটির জন্য আলাদা মেসেজ লিখুন, এয়ারলাইন ও রুটসহ।",
  notNoted: (quote) => `“${quote}” অভিযোগের জন্য কী বোঝায় তা আমি বুঝতে পারিনি, তাই লিখে রাখিনি। এটি আলাদা মেসেজে জানান।`,
  several: "আপনি একাধিক নম্বরও লিখতে পারেন, যেমন 1 ও 2।",
  notedOther: "এই অভিযোগের জন্য আমি এটি লিখে রেখেছি।",
  askSubmitted: "আপনি ফর্ম পূরণ করেছেন, তা আমি লিখে রেখেছি। ফর্ম পূরণ করা আর জমা দেওয়া এক নয়। আপনি কি সেটি জমাও দিয়েছেন? হ্যাঁ বা না লিখুন।",
  cannotSettle: "হক অভিযোগের নিষ্পত্তিও করতে পারে না। তা শুধু কোম্পানি, বা যে কর্তৃপক্ষের কাছে আপনি অভিযোগ করেন, তারাই পারে।",
  bothNext: "আমি এগুলো আলাদা অভিযোগ হিসেবে রেখেছি। কোনটির জন্য পরের ধাপ বা চিঠি চান, জানান।",
  notSent: "না। হক কিছু পাঠায়নি, কারও সঙ্গে যোগাযোগও করেনি। হক শুধু ড্রাফ্ট তৈরি করে, আপনার হয়ে অভিযোগ জমা দেয় না। অভিযোগ আপনাকেই পাঠাতে হয়।",
  draft: "এটি শুধু একটি ড্রাফ্ট। হক এটি কাউকে পাঠায়নি।",
  letter: { first: "এই আপনার চিঠি, এখন পর্যন্ত যা বলেছেন তা সহ।", nodal: "এই নোডাল অফিসারকে লেখা চিঠি।", appellate: "এই অ্যাপিলেট অথরিটিকে লেখা চিঠি।", airsewa: "এই আপনার AirSewa অভিযোগের লেখা।" },
  wrote: (quote) => `আপনি লিখেছিলেন “${quote}”।`,
  bands: (first, second, third) => `ফ্লাইটটি কত সময়ের ছিল, তার উপর নিয়মে সীমা ঠিক হয়: 1 ঘণ্টা পর্যন্ত ₹${first}, 1 ঘণ্টার বেশি থেকে 2 ঘণ্টা পর্যন্ত ₹${second}, আর তার চেয়ে লম্বা ফ্লাইটে ₹${third}।`,
  order: "আগের ধাপে যা সমাধান হয়নি, প্রতিটি ধাপ তার জন্য।",
  orderSteps: ["এয়ারলাইনের কাস্টমার কেয়ার। কেস বা রেফারেন্স নম্বর রেখে দিন।", "এয়ারলাইনের নোডাল অফিসার, যদি সেই উত্তরে আপনি সন্তুষ্ট না হন।", "এয়ারলাইনের অ্যাপিলেট অথরিটি, যদি নোডাল অফিসার সমাধান না করেন।", "AirSewa, বিমানযাত্রীদের জন্য সরকারি পোর্টাল, যদি এয়ারলাইন সমাধান না করে।"],
  evidence: "এগুলি রেখে দিন। কপি পাঠান, আসল নয়।",
  proofTicket: "আপনার টিকিট বা বুকিংয়ের প্রমাণ, যাতে PNR আছে।",
  proofNotice: "ফ্লাইট বাতিলের মেসেজ বা ইমেল, যাতে পাওয়ার তারিখ ও সময় দেখা যায়।",
  proofConnection: "কানেক্টিং ফ্লাইটের টিকিট, যাতে দেখা যায় টিকিট নম্বর একই কি না।",
  proofContact: "বুকিংয়ের সময় ফোন নম্বর বা ইমেল দিয়েছিলেন কি না, তা দেখায় এমন কিছু।",
  proofCause: "কারণ নিয়ে এয়ারলাইন যা বলেছে বা লিখেছে।",
  proofComplaint: "আপনার অভিযোগ, তার কেস বা রেফারেন্স নম্বর, এবং প্রতিটি উত্তর।",
  begin: "প্রথম ধাপ হল এয়ারলাইনের কাছেই অভিযোগ করা।",
  beginSteps: ["চিঠিটি পূরণ করে এয়ারলাইনের কাস্টমার কেয়ারে পাঠান।", "কেস বা রেফারেন্স নম্বর, টিকিট ও বাতিলের মেসেজ রেখে দিন।", "এয়ারলাইন রাজি না হলে বা উত্তর না দিলে আমাকে জানান। আমি পরের ধাপ বলব।"],
  complained: "আপনি এয়ারলাইনের কাছে অভিযোগ করেছেন, তা আমি লিখে রেখেছি।",
  notSentYet: "আপনি অভিযোগটি এখনও পাঠাননি, তা আমি লিখে রেখেছি।",
  acknowledged: "আপনার অভিযোগ পাওয়া গেছে, তা আমি লিখে রেখেছি। এটি এখনও সিদ্ধান্ত নয়, তাই আপনি উত্তরের জন্য অপেক্ষা করতে পারেন।",
  decided: "সিদ্ধান্ত এসেছে, তা আমি লিখে রেখেছি। তাতে কী আছে জানান: এয়ারলাইন রাজি হয়নি, কিছু দিতে চেয়েছে, না মিটিয়ে দিয়েছে? পরের ধাপ শুধু সেই সমস্যার জন্য যা মেটেনি।",
  unsolved: "এয়ারলাইনের উত্তরে সমস্যা মেটেনি, তা আমি লিখে রেখেছি।",
  waiting: "কেস বা রেফারেন্স নম্বর ও প্রতিটি উত্তর রেখে দিন। এয়ারলাইন রাজি না হলে, বা আপনি সন্তুষ্ট না হলে, আমাকে জানান। আমি পরের ধাপ বলব।",
  refused: "এয়ারলাইন রাজি হয়নি, তা আমি লিখে রেখেছি।",
  noReply: "এয়ারলাইন উত্তর দেয়নি, তা আমি লিখে রেখেছি।",
  offeredFlight: "এয়ারলাইন অন্য ফ্লাইট দিতে চেয়েছে, তা আমি লিখে রেখেছি।",
  beforeAccepting: "মেনে নেওয়ার আগে নতুন ফ্লাইটের তথ্য লিখিতভাবে চান। সেটি মেনে নেওয়ার পরে আর কী চাইতে পারেন, তা আমি এখনও বলতে পারি না।",
  accepted: (quote) => `আপনি লিখেছিলেন “${quote}”। নিয়মে হয় আপনার পছন্দমতো অন্য ফ্লাইট, নয়তো টিকিটের পুরো রিফান্ড ও সঙ্গে ক্ষতিপূরণ। তাই অন্য ফ্লাইটটি নেওয়ার পরে রিফান্ড বা ক্ষতিপূরণও পাওনা, এ কথা আমি বলতে পারি না, আর তার জন্য দাবি লিখব না। আপনি ওই ফ্লাইট না মেনে থাকলে আমাকে জানান।`,
  offeredRefund: "এয়ারলাইন রিফান্ড দিতে চেয়েছে, তা আমি লিখে রেখেছি।",
  checkRefund: "এয়ারলাইন কত টাকা কবে দেবে, তা লিখিতভাবে জানাতে বলুন।",
  resolved: "ভালো, বিষয়টি মিটে গেছে বলে আমি লিখে রেখেছি। কাগজপত্র এখন রেখে দিন। কিছু বাকি থাকলে এখানেই জানান।",
  refund: { full: "আপনি পুরো রিফান্ড পেয়েছেন, তা আমি লিখে রেখেছি।", partial: "আপনি রিফান্ডের একটি অংশ পেয়েছেন, তা আমি লিখে রেখেছি।", received: "আপনি টাকা পেয়েছেন, তা আমি লিখে রেখেছি।", outstanding: "আপনি রিফান্ড পাননি, তা আমি লিখে রেখেছি।", promised: "রিফান্ড দেওয়ার কথা দেওয়া হয়েছে, তা আমি লিখে রেখেছি। আপনি তা এখনও পাননি।", refused: "রিফান্ড দিতে রাজি হয়নি, তা আমি লিখে রেখেছি।" },
  compensation: { full: "আপনি পুরো ক্ষতিপূরণ পেয়েছেন, তা আমি লিখে রেখেছি।", received: "আপনি ক্ষতিপূরণ পেয়েছেন, তা আমি লিখে রেখেছি।", partial: "আপনি ক্ষতিপূরণের একটি অংশ পেয়েছেন, তা আমি লিখে রেখেছি।", outstanding: "আপনি ক্ষতিপূরণ পাননি, তা আমি লিখে রেখেছি।", refused: "ক্ষতিপূরণ দিতে রাজি হয়নি, তা আমি লিখে রেখেছি।", promised: "ক্ষতিপূরণ দেওয়ার কথা দেওয়া হয়েছে, তা আমি লিখে রেখেছি। আপনি তা এখনও পাননি।" },
  askOutstanding: "শুধু এতে এই বিষয়টি বন্ধ হয় না। আপনি যা চেয়েছিলেন, তার কিছু কি এখনও বাকি আছে? হ্যাঁ বা না লিখুন। “না” লিখলে তবেই আমি এটি মিটে গেছে বলে লিখব।",
  staysOpen: "এই বিষয়টি খোলা থাকবে। কী এখনও পাননি জানান, অথবা পরের ধাপ বা চিঠি চান। এয়ারলাইন বাকিটা দিতে রাজি না হলে, তাও জানান।",
  tellWhenOver: "এই বিষয়টি খোলা থাকবে। আর কিছু বাকি না থাকলে আমাকে জানান।",
  letterMoney: { full: "আমি পুরো রিফান্ড পেয়েছি।", partial: "আমি রিফান্ডের শুধু একটি অংশ পেয়েছি।", received: "আমি কিছু টাকা পেয়েছি।", compensation: "আমি ক্ষতিপূরণ পেয়েছি।" },
  contacted: "আপনি এয়ারলাইনের সঙ্গে যোগাযোগ করেছিলেন, তা আমি লিখে রেখেছি। শুধু এতে অভিযোগ করা হয় না।",
  notThat: "ঠিক আছে, আমি এটি লিখিনি। অভিযোগের কী হল, অন্যভাবে বলুন।",
  askNotice: (quote) => `আপনি লিখেছেন “${quote}”। ফ্লাইট ছাড়ার এতটা আগে কি আপনাকে জানানো হয়েছিল? হ্যাঁ বা না লিখুন। টাকার পরিমাণ এর উপর নির্ভর করে।`,
  askTime: (quote) => `ঠিক আছে, “${quote}” কে আমি ফ্লাইট ছাড়ার আগের সময় ধরব না। ফ্লাইট ছাড়ার কতক্ষণ আগে আপনাকে জানানো হয়েছিল? যেমন: “ফ্লাইট ছাড়ার 5 ঘণ্টা আগে”। জানা না থাকলে অসুবিধা নেই।`,
  noticeWaits: (quote) => `“${quote}” আমি রেখে দিয়েছি, কিন্তু ব্যবহার করিনি: এটি ফ্লাইট ছাড়ার আগের সময় কি না, তা জানা বাকি। এই ফ্লাইটের নাম দিয়ে লিখুন।`,
  askLater: "এটি নিয়ে আমার আরও একটি প্রশ্ন আছে। এটি নিয়ে এগোতে চাইলে এর নাম লিখুন।",
  askNext: (quote) => `“${quote}” নিয়েও আমি আপনাকে জিজ্ঞাসা করব। আমি এখনও এটি লিখে রাখিনি।`,
  askStatus: (quote, meaning) => `আপনি লিখেছেন “${quote}”। এর মানে কি ${meaning}? হ্যাঁ বা না লিখুন। আমি এখনও এটি লিখে রাখিনি।`,
  meaning: { complained: "আপনি নিজেই অভিযোগ পাঠিয়েছেন", refused: "ওরা রাজি হয়নি", no_reply: "ওরা উত্তর দেয়নি", unsolved: "ওদের উত্তরে সমস্যা মেটেনি", decided: "ওদের সিদ্ধান্ত এসেছে", resolved: "বিষয়টি মিটে গেছে আর কিছু বাকি নেই", refunded: "টাকা আপনার কাছে পৌঁছেছে" },
  moneyMeaning: {
    refund: { full: "পুরো রিফান্ড আপনার কাছে পৌঁছেছে", partial: "রিফান্ডের শুধু একটি অংশ আপনার কাছে পৌঁছেছে", received: "এই বিষয়টির টাকা আপনার কাছে পৌঁছেছে", not_received: "রিফান্ড আপনার কাছে পৌঁছায়নি", promised: "রিফান্ড দেওয়ার কথা দেওয়া হয়েছে, কিন্তু তা এখনও পৌঁছায়নি", refused: "ওরা রিফান্ড দিতে রাজি হয়নি" },
    compensation: { full: "পুরো ক্ষতিপূরণ আপনার কাছে পৌঁছেছে", partial: "ক্ষতিপূরণের শুধু একটি অংশ আপনার কাছে পৌঁছেছে", received: "ক্ষতিপূরণ আপনার কাছে পৌঁছেছে", not_received: "ক্ষতিপূরণ আপনার কাছে পৌঁছায়নি", promised: "ক্ষতিপূরণ দেওয়ার কথা দেওয়া হয়েছে, কিন্তু তা এখনও পৌঁছায়নি", refused: "ওরা ক্ষতিপূরণ দিতে রাজি হয়নি" },
  },
  movedTo: (from, to) => `আমি কথাটি “${from}” থেকে সরিয়ে “${to}”-এ লিখে রেখেছি। আগেরটিতে এটি আর ধরা হবে না।`,
  before: (name) => `আমি আগেই ${name}-এর কাছে অভিযোগ করেছি। আমার কেস বা রেফারেন্স নম্বর [কেস বা রেফারেন্স নম্বর]।`,
  beforeNodal: "তারপর আমি নোডাল অফিসারকে লিখেছি, কিন্তু সমস্যার সমাধান হয়নি।",
  beforeAppellate: "আমি অ্যাপিলেট অথরিটিকেও লিখেছি, কিন্তু সমস্যার সমাধান হয়নি।",
  outcome: { refused: "এয়ারলাইন আমার অনুরোধ মানেনি।", no_reply: "আমি কোনো উত্তর পাইনি।", unsolved: "যে উত্তর পেয়েছি, তাতে সমস্যা মেটেনি।" },
  please: { nodal: "অনুগ্রহ করে নোডাল অফিসার হিসেবে এই অভিযোগটি দেখুন এবং আমাকে লিখিতভাবে উত্তর দিন।", appellate: "অনুগ্রহ করে এটিকে আমার আপিল হিসেবে নিন এবং আমাকে লিখিতভাবে উত্তর দিন।" },
  end: (rule, name) => `এই অনুরোধ এই নিয়ম অনুযায়ী: ${rule}।\n\nধন্যবাদ,\n${name}`,
  name: "[নাম]",
};

const REPLIES = { en: EN, hi: HI, bn: BN };

const RULE_STARTS = SOURCES[RULE.source].effectiveFrom;

// Whether Haq has sent the complaint. True for any problem, so it needs no model and no rule.
export function aboutSending(it: Case | null, lang: Lang, settles = false): string {
  const t = REPLIES[lang];
  if (settles) return `${aboutSending(it, lang)} ${t.cannotSettle}`;
  if (!it?.complained) return t.notSent;
  // Only their own words that it was received allow Haq to say so. A refusal or silence does not.
  return it.progress === "acknowledged" ? t.youHeard : t.youSent;
}
// Which of several flights a reply is for.
export const aboutCase = (name: string, lang: Lang) => REPLIES[lang].about(name);

// What has reached them and what has not, each said for itself.
const moneyLines = ({ refund, compensation }: Case, t: typeof EN) => [refund && t.refund[String(refund.value)], compensation && t.compensation[String(compensation.value)]].filter((line): line is string => !!line);
const moneyCame = (it: Case) => [it.refund?.value, it.compensation?.value].some((value) => value === "full" || value === "partial" || value === "received");
const moneyOf = ({ refund, compensation, remaining }: Case) => JSON.stringify([refund?.value, compensation?.value, remaining]);
// What Haq asked about the time when they were told, for a flight that is not the one in hand.
export function waitingNotice(it: Case, lang: Lang) {
  const doubt = it.doubts.find(({ field }) => field === "notice");
  return doubt && isCovered(it) && !it.facts.notice && !it.facts.extraordinary?.value && !it.facts.contactMissing?.value && !it.resolved ? REPLIES[lang].noticeWaits(doubt.quote) : null;
}
const meaningOf = (doubt: Doubt, t: typeof EN) => (doubt.field === "status" && doubt.money ? t.moneyMeaning[doubt.money.of][doubt.money.state] : t.meaning[String(doubt.value)]);
export const movedTo = (from: string, to: string, lang: Lang) => REPLIES[lang].movedTo(from, to);
function notedFor(it: Case, lang: Lang) {
  const { now, subject } = it;
  const t = REPLIES[lang];
  if (now.status === "refunded") return [...moneyLines(it, t), it.resolved ? t.resolved : t.tellWhenOver].join(" ");
  const noted: Partial<Record<Case["now"]["status"], string>> = { not_sent: t.notSentYet, filled: t.askSubmitted, complained: t.complained, acknowledged: t.acknowledged, no_reply: t.noReply, refused: t.refused, unsolved: t.unsolved, decided: t.decided, offered_flight: `${t.offeredFlight} ${t.beforeAccepting}`, offered_refund: `${t.offeredRefund} ${t.checkRefund}`, resolved: t.resolved, contacted: t.contacted };
  // The other wordings speak of an airline.
  if (subject !== "flight" && subject !== null && !["not_said", "not_sent", "filled", "acknowledged", "resolved"].includes(now.status)) return t.notedOther;
  return noted[now.status];
}

// The reply to a message about several problems. Each one is answered by itself, under its own
// name. When only one needs more than a note, that one gets its full reply. `last` is what Haq
// could not place or read, and is said as well: nothing is left out silently.
export type PartReply = { before: Case; it: Case; name: string; isReport: boolean; isShared: boolean };
export function composeParts(parts: PartReply[], last: string[], isAsking: boolean, lang: Lang, on: string): { body: Record<string, unknown>; asks?: { id: number; asks: CaseRecord["asks"] } } {
  const t = REPLIES[lang];
  const made = parts.map((part) => ({ ...part, ...(part.isShared ? { body: {} as Record<string, unknown>, asks: undefined, question: undefined } : compose(part.before, part.it, lang, on)) }));
  if (made.some(({ body }) => body.waiting)) return { body: { covered: false, waiting: true } };
  // Money came: whether anything is left is asked only when nothing else needs an answer first.
  const isPaid = (it: Case) => it.now.status === "refunded";
  const wanting = made.filter(({ it, isReport, isShared }) => !isShared && !isReport && it.now.wants !== "nothing_specific" && !it.resolved);
  const open = made.filter(({ it, isShared, body, isReport }) => !isShared && !it.resolved && !isPaid(it) && (!isReport || isCovered(it) || it.event === "unclear" || body.reply));
  // A yes or no that Haq needs before it can go on.
  const needing = made.filter(({ asks }) => asks === "complained" || asks === "submitted" || asks === "cancelled" || asks === "india" || asks === "status" || asks === "notice" || asks === "fact");
  const paid = made.filter(({ it, asks }) => isPaid(it) && asks === "outstanding");
  // Two that each need a yes or no: the first is asked now, and the other is kept.
  const isFirstOf = needing.length > 1 && needing.every(({ asks }) => asks === "notice" || asks === "cancelled");
  const full = wanting.length === 1 ? wanting[0] : (needing.length === 1 || isFirstOf) && !isAsking ? needing[0] : open.length === 1 && !made.some((one) => one.isShared && !one.it.resolved) ? open[0] : !open.length && paid.length === 1 && !isAsking ? paid[0] : undefined;
  const line = (one: (typeof made)[number]) => {
    const reply = one.body.reply as Reply | undefined;
    const isLater = isFirstOf && !!one.question;
    const said = one.isReport ? [one.body.owed, one.body.message, ...(reply?.text ?? [])].filter(Boolean).join(" ").replace(isLater ? one.question! : "\0", one.asks === "notice" ? (waitingNotice(one.it, lang) ?? "") : t.askLater) : (notedFor(one.it, lang) ?? reply?.text.join(" ") ?? one.body.message);
    return [t.about(one.name), said].filter(Boolean).join(" ");
  };
  const others = made.filter((one) => one !== full).map(line);
  if (full) {
    const { body, asks, it, name } = full;
    const lead = [...others, t.about(name)];
    const kept = asks && !isAsking ? { asks: { id: it.id, asks } } : {};
    const reply = body.reply as Reply | undefined;
    if (reply) return { body: { ...body, reply: { ...reply, text: [...lead, ...reply.text, ...last] } }, ...kept };
    const key = typeof body.owed === "string" ? "owed" : "message";
    return { body: { ...body, [key]: [...lead, body[key], ...last].filter(Boolean).join(" ") }, ...kept };
  }
  const source = made.find(({ body }) => body.source)?.body;
  const isMore = !isAsking && made.some(({ it }) => !it.resolved && it.subject === "flight");
  return { body: { covered: false, reply: { text: [...others, ...last, ...(isMore ? [t.bothNext] : [])], ...(source && { source: source.source, reviewed: source.reviewed }) } } };
}
export const notNoted = (quote: string, lang: Lang) => REPLIES[lang].notNoted(quote);
export const oneAtATime = (lang: Lang) => REPLIES[lang].oneAtATime;
export const severalNumbers = (lang: Lang) => REPLIES[lang].several;

// "Both refused": what is noted for each complaint, one by one. A letter or a step is for one of them.
export function composeBoth(cases: { it: Case; name: string }[], lang: Lang): Reply {
  const t = REPLIES[lang];
  const lines = cases.map(({ it, name }) => [t.about(name), notedFor(it, lang)].filter(Boolean).join(" "));
  return { text: cases.every(({ it }) => it.resolved) ? lines : [...lines, t.bothNext] };
}

// `question`: the words of the reply that ask for a yes or no, when they may have to wait.
type Result = { body: Record<string, unknown>; asks?: CaseRecord["asks"]; question?: string };

// Why Haq must not say what is owed yet, or at all, although a flight was cancelled. The first
// reason that applies. Checked for every reply, so no follow-up can get around it.
function stopFor(it: Case, on: string): { is: "outside" | "askIndia" | "askAirline" | "accepted" | "askFact" } | { is: "older" | "askWhen"; starts: string } | { is: "waiting" } | null {
  const india = it.facts.india?.value;
  if (india === false) return { is: "outside" };
  // One end of the route is a place Haq does not know to be in India, or the airline is
  // not known to be Indian.
  if (india === undefined && (it.places.from || it.places.to || (it.carrier && it.carrier.origin !== "indian"))) return { is: "askIndia" };
  const choice: Choice = ruleFor(eventSpan(it), on);
  if ("starts" in choice) return { is: choice.is === "none" ? "older" : "askWhen", starts: choice.starts };
  if (choice.version.rule !== RULE) return { is: "waiting" }; // a version Haq has no wording for
  if (it.doubts.some(({ field }) => field === "fact")) return { is: "askFact" }; // it decides what they can ask for
  if (it.unsure.some(({ fact, quotes }) => fact === "airline" && quotes.length) && String(it.details.airline?.value).includes(":")) return { is: "askAirline" };
  return it.facts.accepted?.value === true ? { is: "accepted" } : null;
}

// `before` is the same problem without the latest message, `it` is the problem with it.
export function compose(before: Case, it: Case, lang: Lang, on = indiaToday()): Result {
  const result = withDoubt(it, lang, composeOne(before, it, lang, on));
  if (it.now.status !== "filled" || openQuestion(it)) return result;
  // A form filled in is not yet a complaint sent. True for any problem, so it needs no rule.
  const ask = REPLIES[lang].askSubmitted;
  const { wants } = it.now;
  const given = result.body.reply as Reply | undefined;
  if (!given || wants === "nothing_specific" || wants === "next_step") return { body: { covered: false, reply: { text: [ask] } }, asks: "submitted" };
  return { body: { ...result.body, reply: { ...given, text: [...given.text, ask] } }, asks: "submitted" };
}

// What only Sarvam read is still a question, whatever else the reply says. It takes the place of asking for a date
// or for what is left, which can wait. Never a second question: where something else has to be asked first, the
// reply says that this is not noted yet, and it is asked in its turn.
function withDoubt(it: Case, lang: Lang, result: Result): Result {
  const t = REPLIES[lang];
  const doubt = it.doubts.find((one) => one.field === "status" && meaningOf(one, t));
  const { body, asks } = result;
  const reply = body.reply as Reply | undefined;
  if (!doubt || asks === "status" || body.waiting || openQuestion(it)) return result;
  const canWait = !asks || asks === "date" || asks === "operator" || asks === "outstanding";
  const isNew = doubt.source.entry === it.entries.at(-1)?.id;
  // Said at once only where a step or an amount may rest on it. Anything else is kept too, and asked in its turn.
  if (!canWait && !(isNew && ((doubt.field === "status" && doubt.money) || doubt.value === "refused"))) return result;
  const line = canWait ? t.askStatus(doubt.quote, meaningOf(doubt, t)!) : t.askNext(doubt.quote);
  const isQuestion = (one: string) => one === WORDS[lang].askDate || one === WORDS[lang].askOperator || one === t.askOutstanding;
  // The open question stays last, because the next message is read as the answer to it.
  const join = (lines: string[]) => (canWait ? [...lines.filter((one) => !isQuestion(one)), line] : [...lines.slice(0, -1), line, ...lines.slice(-1)]);
  const last = result.question;
  const text = (words: string) => (canWait || !last || !words.endsWith(last) ? `${words} ${line}`.trim() : `${words.slice(0, -last.length)}${line} ${last}`);
  const full = reply ? { ...body, reply: { ...reply, text: join(reply.text) } } : typeof body.owed === "string" ? { ...body, owed: text(body.owed) } : { ...body, message: text(String(body.message ?? "")) };
  return canWait ? { body: full, asks: "status", question: line } : { ...result, body: full };
}

const ASKS_LETTER = /letter|complaint|mail|draft|shikayat|chitt?hi|chithi|obhijog|patra|शिकायत|पत्र|चिट्ठी|मेल|চিঠি|অভিযোগ|মেইল/iu;
function tellDetails(it: Case, lang: Lang, question: string): string[] {
  const t = REPLIES[lang];
  const keys = asksDetails(question) ?? [];
  const two = it.unsure.filter(({ fact }) => (keys as string[]).includes(fact));
  const known = keys.filter((key) => !two.some(({ fact }) => fact === key)).map((key) => [key, key === "flightDate" ? it.facts.flightDate : it.details[key]] as const);
  const have = known.flatMap(([key, one]) => (one ? [`${t.detail[key]} ${one.quote}`] : []));
  const none = known.flatMap(([key, one]) => (one ? [] : [t.detail[key]]));
  return [...(have.length ? [t.haveDetails(have.join(", "))] : []), ...two.map(({ fact, quotes }) => t.twoDetails(t.detail[fact], quotes.join(", "))), ...(none.length ? [t.noDetails(none.join(", "))] : [])];
}
// The same where there is no problem yet, or none that the name they give fits.
export const noDetails = (question: string, lang: Lang) => REPLIES[lang].noDetails((asksDetails(question) ?? []).map((key) => REPLIES[lang].detail[key]).join(", "));
export const noGuarantee = (lang: Lang) => REPLIES[lang].noGuarantee;

function composeOne(before: Case, it: Case, lang: Lang, on: string): Result {
  const a = WORDS[lang];
  const t = REPLIES[lang];
  const { wants, status, topic } = it.now;
  const plain = wants === "nothing_specific" && status === "not_said";

  // True whatever the problem is, and nobody should believe a complaint has gone out.
  if (wants === "sent") return { body: { covered: false, reply: { text: [aboutSending(it, lang, asksIfSettled(it.entries.at(-1)?.question ?? ""))] } }, asks: before.open ?? undefined };
  const latestWords = it.entries.at(-1)?.question ?? "";
  // "What did I tell you?": from this case, and from nothing else. A question Haq had asked stays open.
  if (asksOnlyDetails(latestWords)) return { body: { covered: false, reply: { text: tellDetails(it, lang, latestWords) } }, asks: before.open ?? undefined };
  // Said of the details, whatever else the reply is about.
  const cost = it.details.ticketCost;
  const demand = demandsCertainty(latestWords);
  const beside = [
    ...(asksDetails(latestWords) ? tellDetails(it, lang, latestWords) : []),
    ...(demand ? [t.noGuarantee] : []),
    ...(it.unused.length ? [t.unused(it.unused.map((quote) => `“${quote}”`).join(", "))] : []),
  ];
  // Not beside the first full answer, where the only amount named is the one that is due.
  if (cost && !before.details.ticketCost && !it.changes.some(({ fact }) => fact === "ticketCost") && !(isCovered(it) && !isCovered(before))) beside.push(t.costNoted(cost.quote));
  const conflict = openQuestion(it);
  if (conflict) return { body: { covered: false, message: [...beside, a.whichFact(conflict.from.quote, conflict.to.quote)].join(" ") } };
  // Good news needs no rule, so it is noted for any problem.
  const settled = it.resolved && (wants === "nothing_specific" || wants === "next_step");
  if (settled && (status === "resolved" || wants === "next_step")) return { body: { covered: false, reply: { text: [...(it.refund?.quote !== before.refund?.quote || it.compensation?.quote !== before.compensation?.quote ? moneyLines(it, t) : []), t.resolved] } } };
  // Only the model read it that way, so it is not noted before they say yes. True for any problem.
  const doubt = it.doubts.find(({ field }) => field === "status");
  const isSame = it.changes.length === before.changes.length && JSON.stringify([it.facts, it.details, it.places, it.causeUnclear, it.event]) === JSON.stringify([before.facts, before.details, before.places, before.causeUnclear, before.event]);
  const isUnchanged = plain && isSame;
  // Money came, or did not. That is noted for itself, and only the person can say that nothing is left.
  const isMoney = status === "refunded" || moneyOf(before) !== moneyOf(it);
  // "The airline refused" is said below, and says the same as "it refused the refund".
  const noted = isMoney ? moneyLines(it, t).filter((line) => !(status === "refused" && line === t.refund.refused)) : [];
  const asksRest = !it.resolved && it.remaining === null && (!!it.refund || !!it.compensation) && before.open !== "outstanding";
  if (isSame && (status === "refunded" || status === "not_said") && (wants === "nothing_specific" ? isMoney : wants === "next_step" && asksRest)) {
    if (it.resolved) return { body: { covered: false, reply: { text: [...noted, t.resolved] } } };
    const isOpen = it.remaining === true;
    return { body: { covered: false, reply: { text: [...moneyLines(it, t), isOpen ? t.staysOpen : t.askOutstanding] } }, ...(!isOpen && { asks: "outstanding" as const }) };
  }
  if (doubt && isUnchanged && meaningOf(doubt, t)) return { body: { covered: false, reply: { text: [t.askStatus(doubt.quote, meaningOf(doubt, t)!)] } }, asks: "status" };
  if (before.open === "status" && isUnchanged && !doubt && readYesNo(it.entries.at(-1)?.question ?? "") === "no") return { body: { covered: false, reply: { text: [t.notThat] } } };
  if (!isCovered(it)) {
    const costChange = it.changes.slice(before.changes.length).filter(({ fact }) => fact === "ticketCost").map(({ from, to }) => a.changed(from.quote, to.quote));
    // Where the airline takes complaints depends on nothing that is still open.
    if (it.isUnstated && wants === "contact" && it.airline && contactFor(it.airline, "first")) return { body: { covered: false, reply: { text: [t.start(findAirline(it.airline)!.name), t.yourself, a.askCancelled], contact: { airline: it.airline, stage: "first" } } }, asks: "cancelled", question: a.askCancelled };
    if (it.event === "unclear") return { body: { covered: false, message: [...beside, ...costChange, ...(before.open === "cancelled" && !isSame && !beside.length && !costChange.length ? [t.added] : []), ...(before.open === "cancelled" && saysUnsure(normalize(it.entries.at(-1)?.question ?? "")) ? [a.notSettled] : []), ...(it.isUnstated && before.open !== "cancelled" ? [a.ifAirline] : []), a.askCancelled].join(" ") }, asks: "cancelled", question: a.askCancelled };
    const why = it.subject === "train" || it.subject === "bus" ? a.notGround : { maybe: a.maybe, delay: a.delay, denied: a.denied, other: a.notFlight }[it.event as string];
    const lines = [...beside, ...costChange, ...(why ? [why] : [])];
    return { body: { covered: false, ...(lines.length && { message: lines.join(" ") }) } };
  }

  const booking = (key: "flightNumber" | "pnr") => (it.unsure.some(({ fact }) => fact === key) ? undefined : (it.details[key]?.value as string | undefined));
  // Only a single day goes in a letter, in the person's own words. "Last week" stays blank.
  const date = isOneDay(it.facts.flightDate?.value) ? it.facts.flightDate!.quote : undefined;
  const details = { flightNumber: booking("flightNumber"), pnr: booking("pnr"), date, carrier: it.carrier, noName: it.noName, cause: it.causeUnclear?.quote };
  const facts = factsOf(it);
  // What was not said is stated as a condition: Haq does not take the place or the date for granted.
  const certain = it.facts.india?.value === true && ruleFor(eventSpan(it), on).is === "covers";
  const { answer: made, requests, paragraphs, missing, namesAmount, needsAirline } = buildAnswer(facts, lang, details, certain ? undefined : a.scope(longDate(RULE_STARTS, lang)));

  // A letter never asks as if nothing had come.
  const come = [it.refund && t.letterMoney[String(it.refund.value)], (it.compensation?.value === "full" || it.compensation?.value === "received" || it.compensation?.value === "partial") && t.letterMoney.compensation].filter((line): line is string => !!line);
  const start = fillIn(a.letterStart, details);
  const answer = come.length && made.complaint.startsWith(start) ? { ...made, complaint: [start, ...come].join("\n\n") + made.complaint.slice(start.length) } : made;
  // Bad weather, or no phone number given, rules out compensation however late they were told.
  const told = facts.notice || facts.extraordinary || facts.contactMissing ? undefined : it.doubts.find(({ field }) => field === "notice");

  // Said out loud, so an established fact never changes without the person seeing it.
  const changes = it.changes.slice(before.changes.length).filter(({ fact }) => !DETAILS.has(fact)).map(({ from, to }) => a.changed(from.quote, to.quote));
  const withoutAirline = (all: Facts) => JSON.stringify({ ...all, airline: undefined });
  const isNew = withoutAirline(factsOf(before)) !== withoutAirline(facts) || (!!facts.causeUnclear && it.causeUnclear?.quote !== before.causeUnclear?.quote);
  // The airline alone changes only the amount. It brings the full answer again when that is what
  // was open, and otherwise the reply they asked for.
  const opensAmount = namesAmount && plain && it.stage === "first" && it.carrier !== null && factsOf(before).airline !== facts.airline;
  // What they said about the airline is answered once, whatever else the reply is about.
  const claim = it.carrier?.said && it.carrier.said !== before.carrier?.said ? aboutAirline(it.carrier, lang) : it.noName && !before.noName && before.open !== "airline" ? [a.noAirline, a.findAirline] : null;
  const money = noted.length ? [...noted, ...(moneyCame(it) ? [t.tellWhenOver] : [])] : [];
  const lead = [...beside, ...(money.length ? [...changes, ...money] : changes.length ? changes : claim ? claim : it.kept ? [t.kept(it.kept.from.quote)] : isNew && isCovered(before) ? [t.added] : [])];
  const reply = (parts: Reply, asks?: CaseRecord["asks"]): Result => {
    // What they said about the time is still a question, and this reply rests on it.
    const askTold = !!told && !asks && (wants === "letter" || (before.open !== "notice" && ( wants === "next_step" || wants === "explanation")));
    const askDate = !!parts.letter && !date && !asks && !askTold; // a letter without its date is not ready
    const askOperator = !!parts.letter && !askDate && !askTold && !asks && !it.carrier && needsAirline;
    return { body: { covered: false, reply: { ...parts, text: [...lead, ...parts.text, ...(askTold ? [t.askNotice(told.quote)] : askDate ? [a.askDate] : askOperator ? [a.askOperator] : [])] } }, asks: askTold ? "notice" : askDate ? "date" : askOperator ? "operator" : asks };
  };

  // Where to complain and what to keep say nothing about what is owed, so those are always answered.
  const stop = stopFor(it, on);
  if (stop && wants !== "contact" && wants !== "evidence") {
    if (stop.is === "waiting") return { body: { covered: false, waiting: true } };
    if (stop.is === "accepted") return reply({ text: [t.accepted(it.facts.accepted!.quote)], source: `${SOURCE}, paragraph ${RULE.paragraphs.late}`, reviewed: statusOf(RULE).legalReviewCompleted });
    if (stop.is === "askFact") return reply({ text: [t.askFact(it.doubts.find(({ field }) => field === "fact")!.quote)] }, "fact");
    if (stop.is === "askAirline") return reply({ text: [t.askAirline(AIRLINES.map((one) => one.name).join(", "))] }, "airline");
    if (stop.is === "askIndia") return reply({ text: [a.askIndia] }, "india");
    if (!("starts" in stop)) return reply({ text: [a.outside(it.facts.india!.quote)] });
    const starts = longDate(stop.starts, lang);
    if (stop.is === "askWhen" && it.told && isOneDay(it.facts.flightDate?.value)) return reply({ text: [a.between(starts)] });
    return stop.is === "older" ? reply({ text: [a.older(starts)] }) : reply({ text: [a.askWhen(starts)] }, date ? undefined : "date");
  }

  // The full answer: the first time, and whenever what they told Haq changes it.
  const isReply = wants === "contact" || wants === "letter" || wants === "evidence";
  const isFirst = !isCovered(before) || stopFor(before, on) !== null;
  if ((isFirst && !stop) || ((isNew || opensAmount) && !isReply)) {
    if (told) return { body: { ...answer, owed: [...beside, ...changes, ...money, answer.owed, t.askNotice(told.quote)].join(" ") }, asks: "notice", question: t.askNotice(told.quote) };
    return { body: { ...answer, owed: [...beside, ...changes, ...money, answer.owed].join(" ") }, asks: needsAirline ? "operator" : date ? undefined : "date" };
  }
  // "No, that was not it": then Haq still has to know the time, and says so once.
  const denied = before.open === "notice" && !facts.notice && !told ? before.doubts.find(({ field }) => field === "notice") : undefined;
  if (denied && plain) return reply({ text: [t.askTime(denied.quote)] });
  if (told && isUnchanged && (before.open !== "notice" || before.doubts.every(({ quote }) => quote !== told.quote))) return reply({ text: [t.askNotice(told.quote)] }, "notice");
  if (demand && !(wants === "letter" && ASKS_LETTER.test(latestWords))) {
    // An amount they name is confirmed only where the rule gives it for the facts of this case.
    const band = facts.cap && !facts.airline && mayPay() ? facts.cap.replaceAll(",", "") : null;
    const wrong = amountsIn(latestWords).filter((amount) => String(amount) !== band);
    return reply({ text: [...(wrong.length ? [t.notConfirmed(wrong.map(rupees).join(", "))] : []), ...explain("amount")], source: answer.source, reviewed: statusOf(RULE).legalReviewCompleted });
  }
  if (claim && plain) return reply({ text: [], source: answer.source, reviewed: statusOf(RULE).legalReviewCompleted });

  const airline = it.airline === null ? null : findAirline(it.airline);
  const name = airline?.name ?? t.theAirline;
  const rule = { source: answer.source, reviewed: statusOf(RULE).legalReviewCompleted };
  const askAirline = () => t.askAirline(AIRLINES.map((one) => one.name).join(", "));
  // An airline with no officer on its website goes from its customer care to AirSewa.
  const noOfficer = !!airline && !airline.later && (it.stage === "nodal" || it.stage === "appellate");
  const stage: Stage = noOfficer ? "airsewa" : it.stage;
  const unknown = !airline && stage !== "airsewa"; // Haq cannot name a contact
  const place = { airline: it.airline, stage };

  function letter(): Reply["letter"] {
    if (stage === "first") return { text: answer.complaint, ...place };
    const solvedBy = STAGES.indexOf(it.stage);
    const parts = [
      start,
      ...come,
      t.before(name),
      ...(solvedBy >= 2 ? [t.beforeNodal] : []),
      ...(solvedBy >= 3 ? [t.beforeAppellate] : []),
      ...(solvedBy === 1 && it.outcome ? [t.outcome[it.outcome]] : []),
      ...requests,
      ...(stage === "airsewa" ? [] : [t.please[stage]]),
      t.end(`${SOURCE}, paragraph ${paragraphs.join(", ")}`, t.name),
    ];
    return { text: parts.join("\n\n"), ...place };
  }

  // Which step is next, and why. Later steps are named only once the earlier ones are used.
  const nextStep = noOfficer ? t.noOfficer(name) : stage === "nodal" ? t.nodal(name) : stage === "appellate" ? t.appellate(name) : stage === "airsewa" ? t.airsewa : t.start(name);
  const contact = contactFor(it.airline, stage) ? { contact: place } : {};

  const whereNow = (): Reply => {
    if (unknown) return { text: [t.noContact] };
    if (stage === "first") return { text: [nextStep, it.complained ? t.waiting : t.after, t.yourself], ...contact };
    return { text: [nextStep, t.reference, ...(wants === "contact" ? [t.yourself] : [])], ...contact };
  };

  // A refusal at the airport does not open the next step. Only the person can say.
  const goesOn = wants === "contact" || wants === "letter" || wants === "next_step" || (wants === "nothing_specific" && (status === "refused" || status === "no_reply" || status === "unsolved"));
  // Asked once already and not answered: they get the first step as well, instead of the question alone.
  const asksAgain = goesOn && it.reported && before.open === "complained" && wants !== "nothing_specific";
  if (goesOn && it.reported && !asksAgain) return reply({ text: [t.askComplained(name)] }, "complained");
  if (asksAgain && !unknown) {
    const first = wants === "letter" ? { text: [t.letter[stage], t.draft], letter: letter(), ...rule } : whereNow();
    return reply({ ...first, text: [...first.text, t.askComplained(name)] }, "complained");
  }
  if (unknown && !it.otherAirline && (wants === "contact" || (goesOn && stage !== "first"))) return reply({ text: [askAirline()] }, "airline");

  const proceed = (first: string[]): Result => {
    // A complaint that has not been answered yet opens nothing, and neither does its receipt.
    if (it.awaiting) return reply({ text: [...first, ...(it.progress === "acknowledged" && !first.length ? [t.acknowledged] : []), t.waiting, t.noDeadline] });
    if (stage !== "first") {
      const next = whereNow();
      return reply({ ...next, text: [...first, ...next.text, t.draft], letter: letter(), ...rule });
    }
    const ask = !airline && !it.otherAirline;
    const need = missing.length ? [a.need(missing)] : [];
    return reply({ text: [...first, t.begin, t.yourself, ...need, ...(ask ? [askAirline()] : unknown ? [t.noContact] : [])], steps: t.beginSteps, ...contact }, ask ? "airline" : undefined);
  };

  if (wants === "contact") {
    const where = whereNow();
    return reply(status === "acknowledged" ? { ...where, text: [t.acknowledged, ...where.text] } : where);
  }
  if (wants === "letter") return reply({ text: [t.letter[stage], t.draft], letter: letter(), ...(stage === "first" ? {} : contact), ...rule });
  if (wants === "evidence") {
    const steps = [t.proofTicket, t.proofNotice, ...(facts.missedConnection ? [t.proofConnection] : []), ...(facts.contactMissing ? [t.proofContact] : []), ...(facts.extraordinary || facts.causeUnclear ? [t.proofCause] : []), t.proofComplaint];
    return reply({ text: [...(status === "complained" ? [t.complained] : status === "acknowledged" ? [t.acknowledged] : []), t.evidence], steps });
  }
  if (wants === "explanation") return topic === "process" ? reply({ text: [t.order], steps: t.orderSteps }) : explained();
  if (wants === "next_step") return proceed(status === "refused" ? [t.refused] : status === "no_reply" ? [t.noReply] : status === "unsolved" ? [t.unsolved] : status === "complained" ? [t.complained] : status === "acknowledged" ? [t.acknowledged] : status === "not_sent" ? [t.notSentYet] : []);

  if (status === "contacted") return it.complained ? reply({ text: [t.contacted, t.waiting] }) : reply({ text: [t.contacted, t.askComplained(name)] }, "complained");
  if (status === "refused") return proceed([t.refused]);
  if (status === "no_reply") return proceed([t.noReply]);
  if (status === "unsolved") return proceed([t.unsolved]);
  if (status === "decided") return reply({ text: [t.decided] });
  if (status === "acknowledged") return reply({ text: [t.acknowledged, t.waiting, t.noDeadline] });
  if (status === "not_sent") {
    const where = whereNow();
    return reply({ ...where, text: [t.notSentYet, ...where.text, ...(where.text.includes(t.yourself) ? [] : [t.yourself])] });
  }
  if (status === "complained") {
    // Written to a later step: that one has to answer first.
    return reply({ text: [t.complained, t.waiting, t.noDeadline] });
  }
  if (status === "offered_flight") return reply({ text: [t.offeredFlight, mayPay() ? a.compensation : a.choice, t.beforeAccepting], ...rule });
  if (status === "offered_refund") return reply({ text: [t.offeredRefund, mayPay() ? a.compensation : a.choice, ...(mayPay() ? [a.exceptions] : []), t.checkRefund], ...rule });

  // Nothing asked: they added a detail, or it is not clear what they need.
  const added = (Object.keys(it.details) as (keyof typeof it.details)[]).filter((key) => it.details[key]?.value !== before.details[key]?.value);
  const dated = date !== undefined && it.facts.flightDate?.value !== before.facts.flightDate?.value;
  if (dated || added.includes("flightNumber") || added.includes("pnr")) return reply({ text: [...(lead.length ? [] : [t.added]), t.letter[stage], t.draft], letter: letter(), ...rule });
  if (added.includes("airline") && airline) return reply(whereNow());
  // Haq asked for the airline and this did not name one.
  if (plain && before.open === "operator" && !it.carrier && !changes.length && !it.kept) return reply({ text: [a.noAirline, a.findAirline] });
  return reply({ text: plain && (it.kept || beside.length) ? [] : changes.length ? [t.same] : [t.unclear] });

  // Whether the facts given so far lead to compensation at all (3.3.2, 3.3.3, 3.3.4).
  function mayPay() {
    return paragraphs[0] === RULE.paragraphs.late;
  }

  function explained(): Result {
    const ask = topic === "amount" && mayPay() && needsAirline;
    return reply({ text: [...explain(), ...(ask && !it.carrier ? [a.askOperator] : [])], ...rule }, ask ? "operator" : undefined);
  }

  function explain(about = topic): string[] {
    const quoted = (fact: "notice" | "cap" | "extraordinary" | "contactMissing") => (it.facts[fact] ? [t.wrote(it.facts[fact]!.quote)] : []);
    const compensable = facts.notice === null || facts.notice === "late" || facts.missedConnection;
    if (facts.contactMissing || facts.extraordinary) {
      return [...(compensable ? [] : [a.noExtra]), ...(facts.contactMissing ? [...quoted("contactMissing"), a.noContact] : []), ...(facts.extraordinary ? [...quoted("extraordinary"), a.extraordinary] : [])];
    }
    if (facts.causeUnclear && compensable) return [a.choice, a.causeUnclear(it.causeUnclear!.quote), a.exceptions];
    const when = facts.notice === "late" ? a.toldLate : facts.notice === "oneDay" ? a.toldOneDay : facts.notice === "twoWeeks" ? a.toldTwoWeeks : null;
    const [first, second, third] = RULE.compensation.map(({ rupees }) => rupees);
    const amount = facts.airline ? (claim ? [] : aboutAirline(it.carrier, lang)) : [t.bands(first, second, third), ...quoted("cap"), ...(facts.cap ? [a.amount(CAPS[lang](facts.cap))] : [])];
    const need = missing.length ? [a.need(missing)] : [];
    const connection = facts.missedConnection && facts.sameTicket === true ? [a.missed] : [];
    const why = [...(when ? [...quoted("notice"), when] : []), ...connection];
    if (mayPay()) return about === "amount" ? [...why, ...amount, a.exceptions, ...need] : [...why, a.compensation, a.exceptions, ...need];
    // Without the facts that decide it, no amount is named as if it were owed.
    const whose = about === "amount" && facts.airline && it.carrier && compensable && !claim ? aboutAirline(it.carrier, lang) : [];
    return [...why, a.choice, ...(facts.notice && !missing.length ? [a.noExtra] : [a.ifLate, ...whose, a.exceptions, ...need])];
  }
}
