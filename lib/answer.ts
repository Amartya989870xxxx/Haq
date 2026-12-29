// The flight cancellation answer: every sentence is fixed wording, chosen by code from the facts.
import type { Cap, Facts } from "./facts.ts";
import { FLIGHT_CANCELLATION as RULE, statusOf } from "./register/rules.ts";
import { SOURCES } from "./register/sources.ts";

export const SOURCE = SOURCES[RULE.source].citation;

// ---------- Fixed wording ----------

// The Hindi and Bengali wording has not been reviewed by a lawyer or translator, so the
// condition is also kept in the DGCA's own English words.
const CAP_CONDITION = RULE.compensationLimit;
export const CAPS = {
  en: (cap: Cap) => `₹${cap} ${CAP_CONDITION}`,
  hi: (cap: Cap) =>
    `₹${cap}, या बुक किए गए एक तरफ़ के बेसिक किराए और एयरलाइन फ्यूल चार्ज का जोड़, इनमें से जो भी कम हो (${CAP_CONDITION})`,
  bn: (cap: Cap) =>
    `₹${cap}, অথবা বুক করা একমুখী বেসিক ভাড়া ও এয়ারলাইনের ফুয়েল চার্জের যোগফল, এর মধ্যে যেটি কম (${CAP_CONDITION})`,
};

export const EN = {
  welcome: "You’re welcome. If something changes, or the airline replies, tell me here.",
  whichProblem: (names: string[]) => `Which problem is this about? Reply with a number. ${names.map((name, i) => `${i + 1}: “${name}”`).join(". ")}. ${names.length + 1}: a new problem.`,
  whichFact: (from: string, to: string) => `Earlier you wrote “${from}”. Now you wrote “${to}”. Is “${to}” correct? Reply yes or no.`,
  changed: (from: string, to: string) => `I changed “${from}” to “${to}”, as you said.`,
  scope: (from: string) => `This is the rule for flights within, to or from India since ${from}.`,
  askDate: "What date was the flight? I’ll put it in the letter.",
  ifAirline: "You haven’t said who cancelled the flight. If the airline did, it must offer you another flight or a refund of the ticket, whichever you accept. Compensation may also be due. That depends on how long before departure you were told, and why it was cancelled.",
  askCancelled: "Did the airline cancel the flight itself? Reply yes or no.",
  notSettled: "I’ve kept this as not settled. The cancellation message or your booking may say who cancelled, or you can ask the airline in writing.",
  maybe: "The rule I have is for a flight the airline has already cancelled. If yours has not been cancelled, nothing is due under it yet. Check the flight’s status on the airline’s own website or app, and tell me here if it is cancelled.",
  delay: "A delay is not a cancellation, so the cancellation rule does not apply. Delays have their own rules, and I can’t explain those yet. If the airline later cancels the flight, tell me here.",
  denied: "Being refused boarding is not a cancellation, so the cancellation rule does not apply. It has its own rules, and I can’t explain those yet.",
  notGround: "The rule I have is only for cancelled flights, not for trains or buses, so I can’t tell you what you are owed here. I’ve kept this as its own problem. If a flight was also cancelled, tell me about it separately.",
  notFlight: "The rule I have is only for a cancelled flight, not for something else that was cancelled, such as a meal or a seat. If the flight itself was also cancelled, tell me here.",
  outside: (route: string) => `The rule I have is for flights within, to or from India. As I understand it, this flight (${route}) neither started nor ended in India, so I can’t tell you what you are owed. If that is wrong, tell me where it started and ended.`,
  askIndia: "The rule I have is for flights within, to or from India. Did this flight start or end in India? Reply yes or no.",
  older: (from: string) => `The rule I have covers flights since ${from}. A different version applied before that, and I don’t have it, so I can’t tell you what you were owed then.`,
  askWhen: (from: string) => `Which version of the rule applies depends on the dates, because the one I have started on ${from}. What date was the flight, and when were you told it was cancelled?`,
  between: (from: string) => `You were told before ${from} and the flight was on or after it. The rule changed that day and does not say which of the two dates decides, so I can’t tell you which version applies.`,
  foreign: (name: string) => `${name} is a foreign airline.`,
  noAirline: "The amount also depends on which airline operated the flight, so I can’t tell you one yet.",
  findAirline: "The operating airline’s name is on your ticket or booking email, often after “operated by”. Tell me when you find it.",
  askOperator: "Which airline operated the flight?",
  needOperator: "which airline operated the flight",
  saidIndian: (name: string) => `You said ${name} is an Indian airline. I can’t verify that.`,
  saidForeign: (name: string) => `You said ${name} is not an Indian airline. I can’t verify that.`,
  unknownAirline: (name: string) => `I can’t verify whether ${name} is an Indian or a foreign airline.`,
  unknownAmount: "The amount depends on this, and I name one only for airlines on my own checked list.",
  settleAirline: "To settle it, ask the airline in writing whether it holds an Air Operator Certificate from DGCA, India’s aviation regulator, or check with DGCA (dgca.gov.in). Also ask which rule it uses and how much it will pay.",
  otherOperator: "If your ticket shows another airline after “operated by”, tell me its name.",
  foreignAmount: "For a foreign airline, the amount can follow the rules of its home country or the Indian rule, so I can’t tell you an amount. Ask the airline to say in writing which rule it uses and how much it will pay.",
  letterForeign: "Please provide either an alternate flight acceptable to me, or a full ticket refund plus the compensation due, and tell me in writing which rule you used for the amount.",
  toldTwoWeeks: "You were told at least two weeks before departure.",
  toldOneDay: "You were told at least 24 hours before departure.",
  toldLate: "You were not told at least 24 hours before departure.",
  missed: "You missed a connecting flight booked on the same ticket number.",
  choice: "The airline must offer you an alternate flight or a ticket refund, whichever you accept.",
  noExtra: "With this much notice, the rule does not add compensation.",
  compensation: "The airline must give you either an alternate flight that you accept, or a full ticket refund plus compensation.",
  amount: (cap: string) => `The compensation is ${cap}.`,
  amountUnknown: "The compensation amount depends on how long the flight is.",
  ifLate: "If you were told less than 24 hours before departure, the airline must give you either an alternate flight that you accept, or a full ticket refund plus compensation.",
  ifSameTicket: "If the connecting flight you missed was on the same ticket number, you may be owed a full refund plus compensation instead of an alternate flight.",
  exceptions: "No compensation is due if the cause was beyond the airline's control, or if you did not give a phone number or email when booking.",
  noContact: "No compensation is due if you did not give a phone number or email when booking. The airline must still refund your ticket or make reasonable efforts to arrange other travel, whichever you choose.",
  extraordinary: "You can ask for an alternate flight or a full ticket refund. No compensation is due if the cause you mentioned really was beyond the airline's control. Ask the airline to confirm the cause in writing.",
  causeUnclear: (quote: string) => `You gave this reason: “${quote}”. I can’t tell whether it counts as beyond the airline's control, so I can’t say that compensation is due, or how much. Ask the airline to confirm the exact cause in writing, and tell me what it says.`,
  need: (items: string[]) => `To be exact, I need to know: ${items.join("; ")}.`,
  needNotice: "how long before departure the airline told you",
  needDuration: "how long the flight was meant to take",
  needDate: "the date of the flight",
  needTicket: "whether the connecting flight was on the same ticket number",
  stepSend: "Send the complaint below to the airline. Fill in the parts in [brackets] first.",
  stepAsk: (items: string[]) => `Find out ${items.join(", and ")}. Then ask me again with these details.`,
  stepKeep: "Keep your ticket, the cancellation message, and a note of when you were told.",
  stepSendKeep: "Send the complaint below to the airline, and keep your ticket and the cancellation message.",
  stepAirSewa: "If the airline does not solve it, complain on the AirSewa app or at airsewa.gov.in.",
  letterStart: "Dear Sir/Madam,\n\nMy name is [name]. My flight [flight number] on [date], PNR [PNR], was cancelled by the airline.",
  letterLate: "I was not informed at least 24 hours before departure.",
  letterMissed: "I also missed a connecting flight booked on the same ticket number.",
  letterWhen: "I was told about the cancellation on [date and time you were told].",
  letterChoice: "Please provide an alternate flight or refund my ticket, whichever I accept.",
  letterCompensation: (cap: string) => `Please provide either an alternate flight acceptable to me, or a full ticket refund plus compensation of ${cap}.`,
  letterCompensationUnknown: "Please provide either an alternate flight acceptable to me, or a full ticket refund plus the compensation due for this flight's length.",
  letterConfirm: "Please also confirm in writing whether compensation is due under paragraph 3.3.2.",
  letterReason: "Please also confirm the reason for the cancellation in writing.",
  letterEnd: (paragraphs: string) => `This request is under ${SOURCE}, paragraph ${paragraphs}.\n\nThank you,\n[name]`,
};

// REVIEW: the Hindi below has not been checked by a fluent reader. See docs/translation-review.md.
export const HI: typeof EN = {
  welcome: "आपका स्वागत है। कुछ बदले या एयरलाइन जवाब दे, तो मुझे यहीं बताएँ।",
  whichProblem: (names) => `यह किस समस्या के बारे में है? नंबर लिखकर जवाब दें। ${names.map((name, i) => `${i + 1}: “${name}”`).join(". ")}. ${names.length + 1}: नई समस्या।`,
  whichFact: (from, to) => `पहले आपने लिखा था “${from}”। अब आपने लिखा है “${to}”। क्या “${to}” सही है? हाँ या नहीं लिखें।`,
  changed: (from, to) => `आपके कहने पर मैंने “${from}” को बदलकर “${to}” कर दिया है।`,
  scope: (from) => `यह नियम ${from} से भारत के अंदर, भारत आने वाली या भारत से जाने वाली फ्लाइटों के लिए है।`,
  askDate: "फ्लाइट किस तारीख की थी? मैं इसे पत्र में लिख दूँगा।",
  ifAirline: "आपने यह नहीं बताया कि फ्लाइट किसने रद्द की। अगर एयरलाइन ने की, तो उसे आपको दूसरी फ्लाइट या टिकट के पैसे वापस देने होंगे, इनमें से जो आपको मंज़ूर हो। मुआवज़ा भी बन सकता है। यह इस पर निर्भर है कि आपको उड़ान से कितने समय पहले बताया गया, और फ्लाइट क्यों रद्द हुई।",
  askCancelled: "क्या एयरलाइन ने फ्लाइट ही रद्द की? हाँ या नहीं लिखें।",
  notSettled: "मैंने इसे अभी तय नहीं माना है। रद्द होने के मैसेज या आपकी बुकिंग में लिखा हो सकता है कि किसने रद्द किया, या आप एयरलाइन से लिखित में पूछ सकते हैं।",
  maybe: "मेरे पास जो नियम है, वह उस फ्लाइट के लिए है जिसे एयरलाइन रद्द कर चुकी है। आपकी फ्लाइट अभी रद्द नहीं हुई है, तो इस नियम से अभी कुछ नहीं मिलता। फ्लाइट की स्थिति एयरलाइन की अपनी वेबसाइट या ऐप पर देखें, और रद्द हो जाए तो मुझे यहीं बताएँ।",
  delay: "देरी होना फ्लाइट रद्द होना नहीं है, इसलिए रद्द होने वाला नियम लागू नहीं होता। देरी के अपने नियम हैं, जो मैं अभी नहीं बता सकता। एयरलाइन बाद में फ्लाइट रद्द कर दे तो मुझे यहीं बताएँ।",
  denied: "बोर्डिंग से मना किया जाना फ्लाइट रद्द होना नहीं है, इसलिए रद्द होने वाला नियम लागू नहीं होता। इसके अपने नियम हैं, जो मैं अभी नहीं बता सकता।",
  notGround: "मेरे पास जो नियम है, वह सिर्फ़ रद्द हुई फ्लाइट के लिए है, ट्रेन या बस के लिए नहीं, इसलिए मैं नहीं बता सकता कि इसमें आपका क्या हक़ बनता है। मैंने इसे एक अलग समस्या के रूप में रखा है। अगर कोई फ्लाइट भी रद्द हुई है, तो उसके बारे में अलग से बताएँ।",
  notFlight: "मेरे पास जो नियम है, वह सिर्फ़ रद्द हुई फ्लाइट के लिए है, खाने या सीट जैसी किसी और रद्द हुई चीज़ के लिए नहीं। अगर फ्लाइट भी रद्द हुई थी, तो मुझे यहीं बताएँ।",
  outside: (route) => `मेरे पास जो नियम है, वह भारत के अंदर, भारत आने वाली या भारत से जाने वाली फ्लाइटों के लिए है। मेरी समझ से यह फ्लाइट (${route}) न भारत से चली, न भारत पहुँची, इसलिए मैं नहीं बता सकता कि आपको क्या मिलना चाहिए। अगर यह गलत है, तो बताएँ कि फ्लाइट कहाँ से कहाँ तक थी।`,
  askIndia: "मेरे पास जो नियम है, वह भारत के अंदर, भारत आने वाली या भारत से जाने वाली फ्लाइटों के लिए है। क्या यह फ्लाइट भारत से चलनी थी या भारत पहुँचनी थी? हाँ या नहीं लिखें।",
  older: (from) => `मेरे पास जो नियम है, वह ${from} से लागू है। उससे पहले दूसरा संस्करण लागू था, जो मेरे पास नहीं है, इसलिए मैं नहीं बता सकता कि तब आपको क्या मिलना चाहिए था।`,
  askWhen: (from) => `कौन सा नियम लागू होगा, यह तारीखों पर निर्भर है, क्योंकि मेरे पास वाला नियम ${from} से शुरू हुआ। फ्लाइट किस तारीख की थी, और रद्द होने की बात आपको कब बताई गई?`,
  between: (from) => `आपको ${from} से पहले बताया गया, और फ्लाइट उस दिन या उसके बाद की थी। नियम उसी दिन बदला, और उसमें नहीं लिखा कि इन दोनों में से कौन सी तारीख मानी जाएगी, इसलिए मैं नहीं बता सकता कि कौन सा संस्करण लागू है।`,
  foreign: (name) => `${name} विदेशी एयरलाइन है।`,
  noAirline: "रकम इस पर भी निर्भर है कि फ्लाइट किस एयरलाइन ने चलाई, इसलिए मैं अभी रकम नहीं बता सकता।",
  findAirline: "फ्लाइट चलाने वाली एयरलाइन का नाम आपके टिकट या बुकिंग ईमेल पर होता है, अक्सर “operated by” के बाद। मिलने पर मुझे बताएँ।",
  askOperator: "फ्लाइट किस एयरलाइन ने चलाई थी?",
  needOperator: "फ्लाइट किस एयरलाइन ने चलाई",
  saidIndian: (name) => `आपने बताया कि ${name} भारतीय एयरलाइन है। मैं इसकी पुष्टि नहीं कर सकता।`,
  saidForeign: (name) => `आपने बताया कि ${name} भारतीय एयरलाइन नहीं है। मैं इसकी पुष्टि नहीं कर सकता।`,
  unknownAirline: (name) => `मैं पुष्टि नहीं कर सकता कि ${name} भारतीय एयरलाइन है या विदेशी।`,
  unknownAmount: "रकम इसी पर निर्भर है, और मैं रकम सिर्फ़ उन एयरलाइनों के लिए बताता हूँ जो मेरी जाँची हुई सूची में हैं।",
  settleAirline: "इसे पक्का करने के लिए एयरलाइन से लिखित में पूछें कि क्या उसके पास भारत के विमानन नियामक DGCA का Air Operator Certificate है, या DGCA (dgca.gov.in) से पता करें। यह भी पूछें कि वह कौन सा नियम मानती है और कितनी रकम देगी।",
  otherOperator: "अगर आपके टिकट पर “operated by” के बाद किसी और एयरलाइन का नाम है, तो मुझे वह नाम बताएँ।",
  foreignAmount: "विदेशी एयरलाइन की रकम उसके अपने देश के नियम से या भारतीय नियम से तय हो सकती है, इसलिए मैं रकम नहीं बता सकता। एयरलाइन से लिखित में पूछें कि वह कौन सा नियम मानती है और कितनी रकम देगी।",
  letterForeign: "कृपया या तो मेरी मंज़ूरी वाली दूसरी फ्लाइट दें, या टिकट का पूरा रिफंड और साथ में बनने वाला मुआवज़ा दें, और लिखित में बताएँ कि रकम किस नियम से तय की।",
  toldTwoWeeks: "आपको उड़ान से कम से कम दो हफ्ते पहले बताया गया था।",
  toldOneDay: "आपको उड़ान से कम से कम 24 घंटे पहले बताया गया था।",
  toldLate: "आपको उड़ान से कम से कम 24 घंटे पहले नहीं बताया गया था।",
  missed: "उसी टिकट नंबर पर बुक आपकी कनेक्टिंग फ्लाइट छूट गई।",
  choice: "एयरलाइन को आपको दूसरी फ्लाइट या टिकट का रिफंड देना होगा, इनमें से जो आपको मंज़ूर हो।",
  noExtra: "इतना पहले बताने पर नियम में अलग से मुआवज़ा नहीं है।",
  compensation: "एयरलाइन को या तो आपकी मंज़ूरी वाली दूसरी फ्लाइट देनी होगी, या टिकट का पूरा रिफंड और साथ में मुआवज़ा।",
  amount: (cap) => `मुआवज़ा: ${cap}।`,
  amountUnknown: "मुआवज़े की रकम इस पर निर्भर है कि फ्लाइट कितने समय की है।",
  ifLate: "अगर आपको उड़ान से 24 घंटे से कम पहले बताया गया था, तो एयरलाइन को या तो आपकी मंज़ूरी वाली दूसरी फ्लाइट देनी होगी, या टिकट का पूरा रिफंड और साथ में मुआवज़ा।",
  ifSameTicket: "अगर छूटी हुई कनेक्टिंग फ्लाइट उसी टिकट नंबर पर थी, तो दूसरी फ्लाइट के बदले पूरा रिफंड और मुआवज़ा मिल सकता है।",
  exceptions: "अगर वजह एयरलाइन के नियंत्रण से बाहर थी, या आपने बुकिंग में फोन नंबर या ईमेल नहीं दिया था, तो मुआवज़ा नहीं मिलेगा।",
  noContact: "बुकिंग में फोन नंबर या ईमेल न देने पर मुआवज़ा नहीं मिलता। फिर भी एयरलाइन को टिकट का रिफंड देना होगा या दूसरी यात्रा का इंतज़ाम करने की उचित कोशिश करनी होगी, जो आप चुनें।",
  extraordinary: "आप दूसरी फ्लाइट या टिकट का पूरा रिफंड माँग सकते हैं। अगर आपकी बताई वजह सच में एयरलाइन के नियंत्रण से बाहर थी, तो मुआवज़ा नहीं मिलेगा। एयरलाइन से वजह लिखित में माँगें।",
  causeUnclear: (quote) => `आपने यह वजह बताई: “${quote}”। मैं नहीं बता सकता कि यह एयरलाइन के नियंत्रण से बाहर मानी जाएगी या नहीं, इसलिए यह नहीं कह सकता कि मुआवज़ा बनता है या कितना। एयरलाइन से सही वजह लिखित में माँगें, और वह जो कहे, मुझे बताएँ।`,
  need: (items) => `सही जवाब के लिए मुझे यह जानना है: ${items.join("; ")}।`,
  needNotice: "एयरलाइन ने उड़ान से कितने समय पहले बताया",
  needDuration: "फ्लाइट कितने समय की थी",
  needDate: "फ्लाइट की तारीख",
  needTicket: "कनेक्टिंग फ्लाइट उसी टिकट नंबर पर थी या नहीं",
  stepSend: "नीचे दी गई शिकायत एयरलाइन को भेजें। पहले [ब्रैकेट] वाली जगहें भरें।",
  stepAsk: (items) => `पता करें: ${items.join(", और ")}। फिर यह जानकारी देकर मुझसे दोबारा पूछें।`,
  stepKeep: "अपना टिकट, रद्द होने का मैसेज और आपको कब बताया गया, इसका नोट संभालकर रखें।",
  stepSendKeep: "नीचे दी गई शिकायत एयरलाइन को भेजें, और टिकट व रद्द होने का मैसेज संभालकर रखें।",
  stepAirSewa: "एयरलाइन हल न करे तो AirSewa ऐप या airsewa.gov.in पर शिकायत करें।",
  letterStart: "महोदय/महोदया,\n\nमेरा नाम [नाम] है। मेरी फ्लाइट [फ्लाइट नंबर], तारीख [तारीख], PNR [PNR], एयरलाइन ने रद्द कर दी।",
  letterLate: "मुझे उड़ान से कम से कम 24 घंटे पहले इसकी सूचना नहीं दी गई।",
  letterMissed: "उसी टिकट नंबर पर बुक मेरी कनेक्टिंग फ्लाइट भी छूट गई।",
  letterWhen: "मुझे इसकी सूचना [सूचना मिलने की तारीख और समय] को मिली।",
  letterChoice: "कृपया मुझे दूसरी फ्लाइट या टिकट का रिफंड दें, इनमें से जो मुझे मंज़ूर हो।",
  letterCompensation: (cap) => `कृपया या तो मेरी मंज़ूरी वाली दूसरी फ्लाइट दें, या टिकट का पूरा रिफंड और साथ में यह मुआवज़ा दें: ${cap}।`,
  letterCompensationUnknown: "कृपया या तो मेरी मंज़ूरी वाली दूसरी फ्लाइट दें, या टिकट का पूरा रिफंड और फ्लाइट की अवधि के अनुसार मुआवज़ा दें।",
  letterConfirm: "कृपया लिखित में यह भी बताएँ कि पैराग्राफ 3.3.2 के तहत मुआवज़ा बनता है या नहीं।",
  letterReason: "कृपया फ्लाइट रद्द होने की वजह भी लिखित में बताएँ।",
  letterEnd: (paragraphs) => `यह अनुरोध इस नियम के तहत है: ${SOURCE}, paragraph ${paragraphs}।\n\nधन्यवाद,\n[नाम]`,
};

// REVIEW: the Bengali below has not been checked by a fluent reader. See docs/translation-review.md.
export const BN: typeof EN = {
  welcome: "আপনাকে স্বাগত। কিছু বদলালে বা এয়ারলাইন উত্তর দিলে আমাকে এখানেই জানান।",
  whichProblem: (names) => `এটি কোন সমস্যার বিষয়ে? নম্বর লিখে উত্তর দিন। ${names.map((name, i) => `${i + 1}: “${name}”`).join(". ")}. ${names.length + 1}: নতুন সমস্যা।`,
  whichFact: (from, to) => `আগে আপনি লিখেছিলেন “${from}”। এখন লিখেছেন “${to}”। “${to}” কি ঠিক? হ্যাঁ বা না লিখুন।`,
  changed: (from, to) => `আপনার কথামতো “${from}” বদলে “${to}” করেছি।`,
  scope: (from) => `এই নিয়ম ${from} থেকে ভারতের ভিতরের, ভারতে আসা বা ভারত থেকে যাওয়া ফ্লাইটের জন্য।`,
  askDate: "ফ্লাইটটি কোন তারিখের ছিল? আমি চিঠিতে লিখে দেব।",
  ifAirline: "ফ্লাইটটি কে বাতিল করেছে, তা আপনি বলেননি। এয়ারলাইন করে থাকলে, তাকে আপনাকে অন্য ফ্লাইট অথবা টিকিটের টাকা ফেরত দিতে হবে, যেটি আপনি মেনে নেন। ক্ষতিপূরণও পাওনা হতে পারে। তা নির্ভর করে ফ্লাইট ছাড়ার কত আগে জানানো হয়েছিল, আর কেন বাতিল হয়েছিল তার উপর।",
  askCancelled: "এয়ারলাইন কি ফ্লাইটটাই বাতিল করেছে? হ্যাঁ বা না লিখুন।",
  notSettled: "আমি এটি এখনও ঠিক হয়েছে বলে ধরিনি। কে বাতিল করেছে, তা বাতিলের মেসেজে বা আপনার বুকিংয়ে লেখা থাকতে পারে, অথবা এয়ারলাইনকে লিখিতভাবে জিজ্ঞাসা করতে পারেন।",
  maybe: "আমার কাছে যে নিয়ম আছে, তা এয়ারলাইন আগেই বাতিল করেছে এমন ফ্লাইটের জন্য। আপনার ফ্লাইট এখনও বাতিল না হয়ে থাকলে, এই নিয়মে এখন কিছু পাওনা নেই। এয়ারলাইনের নিজের ওয়েবসাইট বা অ্যাপে ফ্লাইটের অবস্থা দেখুন, আর বাতিল হলে আমাকে এখানেই জানান।",
  delay: "দেরি হওয়া মানে ফ্লাইট বাতিল হওয়া নয়, তাই বাতিলের নিয়ম খাটে না। দেরির আলাদা নিয়ম আছে, যা আমি এখনও বলতে পারি না। এয়ারলাইন পরে ফ্লাইটটি বাতিল করলে আমাকে এখানেই জানান।",
  denied: "বোর্ডিং করতে না দেওয়া মানে ফ্লাইট বাতিল হওয়া নয়, তাই বাতিলের নিয়ম খাটে না। এর আলাদা নিয়ম আছে, যা আমি এখনও বলতে পারি না।",
  notGround: "আমার কাছে যে নিয়ম আছে, তা শুধু বাতিল হওয়া ফ্লাইটের জন্য, ট্রেন বা বাসের জন্য নয়। তাই এখানে আপনার কী পাওনা, তা আমি বলতে পারি না। এটিকে আমি আলাদা সমস্যা হিসেবে রেখেছি। কোনো ফ্লাইটও বাতিল হয়ে থাকলে সেটির কথা আলাদা করে জানান।",
  notFlight: "আমার কাছে যে নিয়ম আছে, তা শুধু বাতিল হওয়া ফ্লাইটের জন্য, খাবার বা সিটের মতো অন্য কিছু বাতিল হলে নয়। ফ্লাইটটিও বাতিল হয়ে থাকলে আমাকে এখানেই জানান।",
  outside: (route) => `আমার কাছে যে নিয়ম আছে, তা ভারতের ভিতরের, ভারতে আসা বা ভারত থেকে যাওয়া ফ্লাইটের জন্য। আমি যা বুঝেছি, এই ফ্লাইট (${route}) ভারত থেকে ছাড়েনি, ভারতে পৌঁছায়ওনি, তাই আপনার কী পাওনা তা আমি বলতে পারি না। এটি ভুল হলে, ফ্লাইটটি কোথা থেকে কোথায় ছিল তা জানান।`,
  askIndia: "আমার কাছে যে নিয়ম আছে, তা ভারতের ভিতরের, ভারতে আসা বা ভারত থেকে যাওয়া ফ্লাইটের জন্য। এই ফ্লাইটটি কি ভারত থেকে ছাড়ার বা ভারতে পৌঁছানোর কথা ছিল? হ্যাঁ বা না লিখুন।",
  older: (from) => `আমার কাছে যে নিয়ম আছে, তা ${from} থেকে চালু। তার আগে অন্য সংস্করণ চালু ছিল, যা আমার কাছে নেই, তাই তখন আপনার কী পাওনা ছিল তা আমি বলতে পারি না।`,
  askWhen: (from) => `কোন নিয়ম খাটবে তা তারিখের উপর নির্ভর করে, কারণ আমার কাছে থাকা নিয়মটি ${from} থেকে শুরু। ফ্লাইটটি কোন তারিখের ছিল, আর বাতিলের কথা আপনাকে কবে জানানো হয়েছিল?`,
  between: (from) => `আপনাকে ${from}-এর আগে জানানো হয়েছিল, আর ফ্লাইটটি ছিল সেই দিন বা তার পরে। নিয়মটি সেই দিনই বদলেছে, আর এই দুটি তারিখের কোনটি ধরা হবে তা সেখানে লেখা নেই, তাই কোন সংস্করণ খাটবে তা আমি বলতে পারি না।`,
  foreign: (name) => `${name} একটি বিদেশি এয়ারলাইন।`,
  noAirline: "টাকার পরিমাণ ফ্লাইটটি কোন এয়ারলাইন চালিয়েছিল তার উপরেও নির্ভর করে, তাই আমি এখনই পরিমাণ বলতে পারি না।",
  findAirline: "যে এয়ারলাইন ফ্লাইটটি চালিয়েছিল তার নাম আপনার টিকিট বা বুকিং ইমেলে থাকে, প্রায়ই “operated by”-এর পরে। পেলে আমাকে জানান।",
  askOperator: "ফ্লাইটটি কোন এয়ারলাইন চালিয়েছিল?",
  needOperator: "ফ্লাইটটি কোন এয়ারলাইন চালিয়েছিল",
  saidIndian: (name) => `আপনি জানিয়েছেন ${name} ভারতীয় এয়ারলাইন। আমি তা যাচাই করতে পারি না।`,
  saidForeign: (name) => `আপনি জানিয়েছেন ${name} ভারতীয় এয়ারলাইন নয়। আমি তা যাচাই করতে পারি না।`,
  unknownAirline: (name) => `${name} ভারতীয় না বিদেশি এয়ারলাইন, তা আমি যাচাই করতে পারি না।`,
  unknownAmount: "টাকার পরিমাণ এর উপরেই নির্ভর করে, আর আমি শুধু আমার যাচাই করা তালিকার এয়ারলাইনের জন্যই পরিমাণ বলি।",
  settleAirline: "নিশ্চিত হতে এয়ারলাইনের কাছে লিখিতভাবে জানতে চান ভারতের বিমান নিয়ন্ত্রক DGCA-র Air Operator Certificate তাদের আছে কি না, অথবা DGCA (dgca.gov.in) থেকে জেনে নিন। তারা কোন নিয়ম মানে আর কত টাকা দেবে, তাও জানতে চান।",
  otherOperator: "আপনার টিকিটে “operated by”-এর পরে অন্য এয়ারলাইনের নাম থাকলে আমাকে সেই নাম জানান।",
  foreignAmount: "বিদেশি এয়ারলাইনের ক্ষেত্রে টাকার পরিমাণ তার নিজের দেশের নিয়মে বা ভারতীয় নিয়মে ঠিক হতে পারে, তাই আমি পরিমাণ বলতে পারি না। এয়ারলাইনের কাছে লিখিতভাবে জানতে চান তারা কোন নিয়ম মানে আর কত টাকা দেবে।",
  letterForeign: "অনুগ্রহ করে হয় আমার পছন্দমতো অন্য ফ্লাইট দিন, নয়তো টিকিটের পুরো রিফান্ড এবং সঙ্গে প্রাপ্য ক্ষতিপূরণ দিন, আর কোন নিয়মে পরিমাণ ঠিক করেছেন তা লিখিতভাবে জানান।",
  toldTwoWeeks: "আপনাকে ফ্লাইট ছাড়ার অন্তত দুই সপ্তাহ আগে জানানো হয়েছিল।",
  toldOneDay: "আপনাকে ফ্লাইট ছাড়ার অন্তত 24 ঘণ্টা আগে জানানো হয়েছিল।",
  toldLate: "আপনাকে ফ্লাইট ছাড়ার অন্তত 24 ঘণ্টা আগে জানানো হয়নি।",
  missed: "একই টিকিট নম্বরে বুক করা আপনার কানেক্টিং ফ্লাইট মিস হয়েছে।",
  choice: "এয়ারলাইনকে আপনাকে অন্য ফ্লাইট অথবা টিকিটের রিফান্ড দিতে হবে, যেটি আপনি মেনে নেন।",
  noExtra: "এত আগে জানালে নিয়মে আলাদা ক্ষতিপূরণ নেই।",
  compensation: "এয়ারলাইনকে হয় আপনার পছন্দমতো অন্য ফ্লাইট দিতে হবে, নয়তো টিকিটের পুরো রিফান্ড এবং সঙ্গে ক্ষতিপূরণ দিতে হবে।",
  amount: (cap) => `ক্ষতিপূরণ: ${cap}।`,
  amountUnknown: "ক্ষতিপূরণের পরিমাণ নির্ভর করে ফ্লাইটটি কত সময়ের তার উপর।",
  ifLate: "ফ্লাইট ছাড়ার 24 ঘণ্টার কম আগে জানানো হয়ে থাকলে, এয়ারলাইনকে হয় আপনার পছন্দমতো অন্য ফ্লাইট দিতে হবে, নয়তো টিকিটের পুরো রিফান্ড এবং সঙ্গে ক্ষতিপূরণ দিতে হবে।",
  ifSameTicket: "মিস হওয়া কানেক্টিং ফ্লাইটটি একই টিকিট নম্বরে থাকলে, অন্য ফ্লাইটের বদলে পুরো রিফান্ড ও ক্ষতিপূরণ পেতে পারেন।",
  exceptions: "কারণটি এয়ারলাইনের নিয়ন্ত্রণের বাইরে হলে, অথবা বুকিংয়ের সময় ফোন নম্বর বা ইমেল না দিয়ে থাকলে, ক্ষতিপূরণ পাওয়া যাবে না।",
  noContact: "বুকিংয়ের সময় ফোন নম্বর বা ইমেল না দিলে ক্ষতিপূরণ পাওয়া যায় না। তবু এয়ারলাইনকে টিকিটের রিফান্ড দিতে হবে বা অন্যভাবে যাওয়ার ব্যবস্থা করার যথাযথ চেষ্টা করতে হবে, যেটি আপনি বেছে নেন।",
  extraordinary: "আপনি অন্য ফ্লাইট বা টিকিটের পুরো রিফান্ড চাইতে পারেন। আপনার বলা কারণটি সত্যিই এয়ারলাইনের নিয়ন্ত্রণের বাইরে হলে ক্ষতিপূরণ পাওয়া যাবে না। এয়ারলাইনের কাছে কারণটি লিখিতভাবে চান।",
  causeUnclear: (quote) => `আপনি এই কারণ জানিয়েছেন: “${quote}”। এটি এয়ারলাইনের নিয়ন্ত্রণের বাইরে বলে ধরা হবে কি না, তা আমি বলতে পারি না। তাই ক্ষতিপূরণ পাওনা কি না, বা কত, তাও বলতে পারি না। এয়ারলাইনের কাছে সঠিক কারণটি লিখিতভাবে চান, আর তারা কী জানায় তা আমাকে বলুন।`,
  need: (items) => `ঠিক উত্তর দিতে আমার জানা দরকার: ${items.join("; ")}।`,
  needNotice: "ফ্লাইট ছাড়ার কত আগে এয়ারলাইন আপনাকে জানিয়েছে",
  needDuration: "ফ্লাইটটি কত সময়ের ছিল",
  needDate: "ফ্লাইটের তারিখ",
  needTicket: "কানেক্টিং ফ্লাইটটি একই টিকিট নম্বরে ছিল কি না",
  stepSend: "নিচের অভিযোগটি এয়ারলাইনকে পাঠান। আগে [ব্র্যাকেট]-এর জায়গাগুলি পূরণ করুন।",
  stepAsk: (items) => `জেনে নিন: ${items.join(", এবং ")}। তারপর এই তথ্য দিয়ে আমাকে আবার জিজ্ঞাসা করুন।`,
  stepKeep: "টিকিট, বাতিলের মেসেজ এবং কখন জানানো হয়েছে তার নোট রেখে দিন।",
  stepSendKeep: "নিচের অভিযোগটি এয়ারলাইনকে পাঠান, এবং টিকিট ও বাতিলের মেসেজ রেখে দিন।",
  stepAirSewa: "এয়ারলাইন সমাধান না করলে AirSewa অ্যাপে বা airsewa.gov.in-এ অভিযোগ করুন।",
  letterStart: "মাননীয় মহাশয়/মহাশয়া,\n\nআমার নাম [নাম]। আমার ফ্লাইট [ফ্লাইট নম্বর], তারিখ [তারিখ], PNR [PNR], এয়ারলাইন বাতিল করেছে।",
  letterLate: "ফ্লাইট ছাড়ার অন্তত 24 ঘণ্টা আগে আমাকে জানানো হয়নি।",
  letterMissed: "একই টিকিট নম্বরে বুক করা আমার কানেক্টিং ফ্লাইটও মিস হয়েছে।",
  letterWhen: "আমাকে বাতিলের কথা জানানো হয়েছে [জানানোর তারিখ ও সময়]।",
  letterChoice: "অনুগ্রহ করে আমাকে অন্য ফ্লাইট অথবা টিকিটের রিফান্ড দিন, যেটি আমি মেনে নিই।",
  letterCompensation: (cap) => `অনুগ্রহ করে হয় আমার পছন্দমতো অন্য ফ্লাইট দিন, নয়তো টিকিটের পুরো রিফান্ড এবং সঙ্গে এই ক্ষতিপূরণ দিন: ${cap}।`,
  letterCompensationUnknown: "অনুগ্রহ করে হয় আমার পছন্দমতো অন্য ফ্লাইট দিন, নয়তো টিকিটের পুরো রিফান্ড এবং ফ্লাইটের সময় অনুযায়ী ক্ষতিপূরণ দিন।",
  letterConfirm: "অনুচ্ছেদ 3.3.2 অনুযায়ী ক্ষতিপূরণ প্রাপ্য কি না, তাও লিখিতভাবে জানান।",
  letterReason: "ফ্লাইট বাতিলের কারণও লিখিতভাবে জানান।",
  letterEnd: (paragraphs) => `এই অনুরোধ এই নিয়ম অনুযায়ী: ${SOURCE}, paragraph ${paragraphs}।\n\nধন্যবাদ,\n[নাম]`,
};

// ---------- The rule: paragraphs 3.3.1 to 3.3.4 ----------

type Carrier = { name: string; origin: "indian" | "foreign" | "unknown"; said: "indian" | "foreign" | "unknown" | null };
type Booking = { flightNumber?: string; pnr?: string; date?: string; carrier?: Carrier | null; noName?: boolean; cause?: string };
const FLIGHT_NUMBER = /\[(flight number|फ्लाइट नंबर|ফ্লাইট নম্বর)\]/;
const DATE = /\[(date|तारीख|তারিখ)\]/;
export const fillIn = (letter: string, { flightNumber, pnr, date }: Booking) =>
  letter.replace(FLIGHT_NUMBER, (blank) => flightNumber ?? blank).replace("[PNR]", () => pnr ?? "[PNR]").replace(DATE, (blank) => date ?? blank);

// Other languages get English rather than an unchecked translation.
export const languageOf = (code: unknown) => (code === "hi-IN" ? "hi" : code === "bn-IN" ? "bn" : "en");
export const WORDS = { en: EN, hi: HI, bn: BN };

export type Lang = keyof typeof WORDS;

// Why no amount is named. Only an airline in Haq's own lists settles that: what the person says
// about one is repeated to them, with what would settle it, but it never brings an amount.
export function aboutAirline(carrier: Carrier | null, lang: Lang): string[] {
  const t = WORDS[lang];
  if (!carrier) return [t.noAirline];
  const { name, origin, said } = carrier;
  if (origin === "indian") return [];
  if (origin === "foreign") return [t.foreign(name), t.foreignAmount];
  return [said === "indian" ? t.saidIndian(name) : said === "foreign" ? t.saidForeign(name) : t.unknownAirline(name), t.unknownAmount, t.settleAirline, ...(said ? [] : [t.otherOperator])];
}

// `details` fills in what the person has already said about the booking.
// `condition` says what the answer takes for granted, when the person has not said it.
export function buildAnswer(facts: Facts, lang: Lang, details: Booking = {}, condition?: string) {
  const t = WORDS[lang];
  const cap = !facts.airline && facts.cap && CAPS[lang](facts.cap); // 3.6.1: an amount only for an Indian airline
  const missedSameTicket = facts.missedConnection && facts.sameTicket === true;

  const owed: string[] = [];
  const letter: string[] = [fillIn(t.letterStart, details)];
  const missing: string[] = [];
  const { choice, late, noContact, extraordinary, foreign } = RULE.paragraphs;
  const unnamed = facts.airline === "unnamed";
  const amount = [...(facts.airline && !(unnamed && !facts.cap) ? [] : [cap ? t.amount(cap) : t.amountUnknown]), ...(facts.airline ? aboutAirline(details.carrier ?? null, lang) : [])];
  let namesAmount = true; // whether compensation, and so where the airline is from, matters here
  let paragraphs: string[];

  if (facts.contactMissing || facts.extraordinary) {
    // 3.3.3 and 3.3.4: alternate flight or refund, never compensation.
    namesAmount = false;
    if (facts.contactMissing) owed.push(t.noContact);
    if (facts.extraordinary) owed.push(t.extraordinary);
    letter.push(t.letterChoice);
    if (facts.extraordinary) letter.push(t.letterReason);
    paragraphs = [...(facts.contactMissing ? [noContact] : []), ...(facts.extraordinary ? [extraordinary] : [])];
  } else if (facts.causeUnclear && (facts.notice === null || facts.notice === "late" || facts.missedConnection)) {
    // Whether 3.3.2 or 3.3.4 applies depends on a cause Haq cannot place, so it claims neither.
    namesAmount = false;
    if (facts.notice === "late") {
      owed.push(t.toldLate);
      letter.push(t.letterLate);
    } else if (!facts.notice) missing.push(t.needNotice);
    if (missedSameTicket) {
      owed.push(t.missed);
      letter.push(t.letterMissed);
    }
    owed.push(t.choice, t.causeUnclear(details.cause ?? ""), t.exceptions);
    letter.push(...(facts.notice ? [] : [t.letterWhen]), t.letterChoice, t.letterReason, t.letterConfirm);
    paragraphs = [choice, late, noContact, extraordinary];
  } else if (facts.notice === "late" || missedSameTicket) {
    // 3.3.2: alternate flight, or full refund plus compensation.
    if (facts.notice === "late") {
      owed.push(t.toldLate);
      letter.push(t.letterLate);
    }
    if (missedSameTicket) {
      owed.push(t.missed);
      letter.push(t.letterMissed);
    }
    owed.push(t.compensation, ...amount, t.exceptions);
    letter.push(facts.airline ? t.letterForeign : cap ? t.letterCompensation(cap) : t.letterCompensationUnknown);
    if (!facts.cap && (!facts.airline || unnamed)) missing.push(t.needDuration);
    paragraphs = [late, noContact, extraordinary, ...(facts.airline ? [foreign] : [])];
  } else {
    // 3.3.1: alternate flight or refund. 3.3.2 is only mentioned as a possibility.
    const askTicket = facts.missedConnection && facts.sameTicket === null;
    if (facts.notice) owed.push(facts.notice === "twoWeeks" ? t.toldTwoWeeks : t.toldOneDay);
    owed.push(t.choice);
    letter.push(...(facts.notice ? [] : [t.letterWhen]), t.letterChoice);
    if (!facts.notice) {
      owed.push(t.ifLate);
      missing.push(t.needNotice);
    } else if (!askTicket) {
      owed.push(t.noExtra);
    }
    if (askTicket) {
      owed.push(t.ifSameTicket);
      missing.push(t.needTicket);
    }
    const compensationPossible = !facts.notice || askTicket;
    if (compensationPossible) {
      if (facts.cap || facts.airline) owed.push(...amount);
      if (!facts.cap && (!facts.airline || unnamed)) missing.push(t.needDuration);
      owed.push(t.exceptions);
      letter.push(t.letterConfirm);
    }
    paragraphs = compensationPossible ? [choice, late, noContact, extraordinary, ...(facts.airline ? [foreign] : [])] : [choice];
    namesAmount = compensationPossible;
  }

  if (condition) owed.push(condition);
  // Which airline it was matters only where an amount would be named. Someone who said they do not
  // know it is not asked again.
  const needsAirline = namesAmount && (unnamed ? !details.noName : facts.airline === "unknown" && !details.carrier?.said);
  // The airline and the date change nothing the steps tell them to find out, only what the letter still lacks.
  const need = [...missing, ...(unnamed && needsAirline ? [t.needOperator] : []), ...(details.date ? [] : [t.needDate])];
  if (need.length) owed.push(t.need(need));
  const requests = letter.slice(1); // what the letter says after its opening
  letter.push(t.letterEnd(paragraphs.join(", ")));
  const answer = {
    covered: true,
    owed: owed.join(" "),
    steps: missing.length
      ? [t.stepAsk(missing), t.stepSendKeep, t.stepAirSewa]
      : [t.stepSend, t.stepKeep, t.stepAirSewa],
    complaint: letter.join("\n\n"),
    source: `${SOURCE}, paragraph ${paragraphs.join(", ")}`,
    reviewed: statusOf(RULE).legalReviewCompleted,
  };
  return { answer, requests, paragraphs, missing, namesAmount, needsAirline };
}
