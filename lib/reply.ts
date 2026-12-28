// The reply to a message about a problem Haq has already explained. The latest message decides
// what comes back. Code picks every sentence from fixed wording. The model only labels what the
// person wants, and never writes a contact, an amount or a step.
import { aboutAirline, buildAnswer, CAPS, fillIn, SOURCE, WORDS, type Lang } from "./answer.ts";
import { DETAILS, eventSpan, factsOf, isCovered, openQuestion, type Case } from "./case.ts";
import type { CaseRecord } from "./case-record.ts";
import { indiaToday, isOneDay, longDate } from "./dates.ts";
import type { Facts } from "./facts.ts";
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
  added: "I’ve added that to your case.",
  kept: (quote: string) => `All right, I kept “${quote}”. Nothing has changed.`,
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
  waiting: "Keep the case or reference number and every reply. If the airline refuses, or you are not satisfied, tell me and I’ll give you the next step.",
  refused: "I’ve noted that the airline refused.",
  noReply: "I’ve noted that the airline has not replied.",
  offeredFlight: "I’ve noted that the airline offered another flight.",
  beforeAccepting: "Ask for the new flight’s details in writing before you accept. I can’t yet say what you could still ask for after accepting it.",
  accepted: (quote: string) => `You wrote “${quote}”. The rule gives either an alternate flight that you accept, or a full ticket refund plus compensation. So after taking the other flight, I can’t say that a refund or compensation is also due, and I won’t write a claim for them. If you did not accept that flight, tell me.`,
  offeredRefund: "I’ve noted that the airline offered a refund.",
  checkRefund: "Ask the airline to confirm in writing how much it will pay and when.",
  resolved: "Good, I’ve noted that this is settled. Keep the papers for now. If something is still missing, tell me here.",
  before: (name: string) => `I have already complained to ${name}. My case or reference number is [case or reference number].`,
  beforeNodal: "I then wrote to the Nodal Officer, but the problem was not solved.",
  beforeAppellate: "I also wrote to the Appellate Authority, but the problem was not solved.",
  outcome: { refused: "The airline refused my request.", no_reply: "I have not received a reply." },
  please: { nodal: "Please review this complaint as the Nodal Officer and answer me in writing.", appellate: "Please treat this as my appeal and answer me in writing." },
  end: (rule: string, name: string) => `This request is under ${rule}.\n\nThank you,\n${name}`,
  name: "[name]",
};

// REVIEW: the Hindi below has not been checked by a fluent reader. See docs/translation-review.md.
const HI: typeof EN = {
  added: "मैंने यह आपके मामले में जोड़ दिया है।",
  kept: (quote) => `ठीक है, मैंने “${quote}” ही रखा है। कुछ नहीं बदला।`,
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
  waiting: "केस या रेफ़रेंस नंबर और हर जवाब संभालकर रखें। एयरलाइन मना करे या आप संतुष्ट न हों, तो मुझे बताएँ। मैं अगला कदम बताऊँगा।",
  refused: "मैंने लिख लिया है कि एयरलाइन ने मना कर दिया।",
  noReply: "मैंने लिख लिया है कि एयरलाइन ने जवाब नहीं दिया।",
  offeredFlight: "मैंने लिख लिया है कि एयरलाइन ने दूसरी फ्लाइट की पेशकश की है।",
  beforeAccepting: "मानने से पहले नई फ्लाइट की जानकारी लिखित में माँगें। उसे मान लेने के बाद आप और क्या माँग सकते हैं, यह मैं अभी नहीं बता सकता।",
  accepted: (quote) => `आपने लिखा था “${quote}”। नियम में या तो आपकी मंज़ूरी वाली दूसरी फ्लाइट है, या टिकट का पूरा रिफंड और साथ में मुआवज़ा। इसलिए दूसरी फ्लाइट ले लेने के बाद मैं यह नहीं कह सकता कि रिफंड या मुआवज़ा भी बनता है, और उनके लिए दावा नहीं लिखूँगा। अगर आपने वह फ्लाइट नहीं मानी थी, तो मुझे बताएँ।`,
  offeredRefund: "मैंने लिख लिया है कि एयरलाइन ने रिफंड की पेशकश की है।",
  checkRefund: "एयरलाइन से लिखित में पूछें कि वह कितनी रकम और कब देगी।",
  resolved: "अच्छा, मैंने लिख लिया है कि यह मामला सुलझ गया। कागज़ अभी संभालकर रखें। कुछ बाकी हो तो यहीं बताएँ।",
  before: (name) => `मैं ${name} से पहले ही शिकायत कर चुका/चुकी हूँ। मेरा केस या रेफ़रेंस नंबर [केस या रेफ़रेंस नंबर] है।`,
  beforeNodal: "फिर मैंने नोडल ऑफिसर को लिखा, पर समस्या हल नहीं हुई।",
  beforeAppellate: "मैंने अपीलेट अथॉरिटी को भी लिखा, पर समस्या हल नहीं हुई।",
  outcome: { refused: "एयरलाइन ने मेरा अनुरोध मना कर दिया।", no_reply: "मुझे कोई जवाब नहीं मिला है।" },
  please: { nodal: "कृपया नोडल ऑफिसर के रूप में इस शिकायत पर विचार करें और मुझे लिखित में जवाब दें।", appellate: "कृपया इसे मेरी अपील मानें और मुझे लिखित में जवाब दें।" },
  end: (rule, name) => `यह अनुरोध इस नियम के तहत है: ${rule}।\n\nधन्यवाद,\n${name}`,
  name: "[नाम]",
};

// REVIEW: the Bengali below has not been checked by a fluent reader. See docs/translation-review.md.
const BN: typeof EN = {
  added: "আমি এটি আপনার বিষয়টিতে যোগ করেছি।",
  kept: (quote) => `ঠিক আছে, আমি “${quote}” রেখেছি। কিছু বদলায়নি।`,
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
  waiting: "কেস বা রেফারেন্স নম্বর ও প্রতিটি উত্তর রেখে দিন। এয়ারলাইন রাজি না হলে, বা আপনি সন্তুষ্ট না হলে, আমাকে জানান। আমি পরের ধাপ বলব।",
  refused: "এয়ারলাইন রাজি হয়নি, তা আমি লিখে রেখেছি।",
  noReply: "এয়ারলাইন উত্তর দেয়নি, তা আমি লিখে রেখেছি।",
  offeredFlight: "এয়ারলাইন অন্য ফ্লাইট দিতে চেয়েছে, তা আমি লিখে রেখেছি।",
  beforeAccepting: "মেনে নেওয়ার আগে নতুন ফ্লাইটের তথ্য লিখিতভাবে চান। সেটি মেনে নেওয়ার পরে আর কী চাইতে পারেন, তা আমি এখনও বলতে পারি না।",
  accepted: (quote) => `আপনি লিখেছিলেন “${quote}”। নিয়মে হয় আপনার পছন্দমতো অন্য ফ্লাইট, নয়তো টিকিটের পুরো রিফান্ড ও সঙ্গে ক্ষতিপূরণ। তাই অন্য ফ্লাইটটি নেওয়ার পরে রিফান্ড বা ক্ষতিপূরণও পাওনা, এ কথা আমি বলতে পারি না, আর তার জন্য দাবি লিখব না। আপনি ওই ফ্লাইট না মেনে থাকলে আমাকে জানান।`,
  offeredRefund: "এয়ারলাইন রিফান্ড দিতে চেয়েছে, তা আমি লিখে রেখেছি।",
  checkRefund: "এয়ারলাইন কত টাকা কবে দেবে, তা লিখিতভাবে জানাতে বলুন।",
  resolved: "ভালো, বিষয়টি মিটে গেছে বলে আমি লিখে রেখেছি। কাগজপত্র এখন রেখে দিন। কিছু বাকি থাকলে এখানেই জানান।",
  before: (name) => `আমি আগেই ${name}-এর কাছে অভিযোগ করেছি। আমার কেস বা রেফারেন্স নম্বর [কেস বা রেফারেন্স নম্বর]।`,
  beforeNodal: "তারপর আমি নোডাল অফিসারকে লিখেছি, কিন্তু সমস্যার সমাধান হয়নি।",
  beforeAppellate: "আমি অ্যাপিলেট অথরিটিকেও লিখেছি, কিন্তু সমস্যার সমাধান হয়নি।",
  outcome: { refused: "এয়ারলাইন আমার অনুরোধ মানেনি।", no_reply: "আমি কোনো উত্তর পাইনি।" },
  please: { nodal: "অনুগ্রহ করে নোডাল অফিসার হিসেবে এই অভিযোগটি দেখুন এবং আমাকে লিখিতভাবে উত্তর দিন।", appellate: "অনুগ্রহ করে এটিকে আমার আপিল হিসেবে নিন এবং আমাকে লিখিতভাবে উত্তর দিন।" },
  end: (rule, name) => `এই অনুরোধ এই নিয়ম অনুযায়ী: ${rule}।\n\nধন্যবাদ,\n${name}`,
  name: "[নাম]",
};

const REPLIES = { en: EN, hi: HI, bn: BN };

const RULE_STARTS = SOURCES[RULE.source].effectiveFrom;

type Result = { body: Record<string, unknown>; asks?: CaseRecord["asks"] };

// Why Haq must not say what is owed yet, or at all, although a flight was cancelled. The first
// reason that applies. Checked for every reply, so no follow-up can get around it.
function stopFor(it: Case, on: string): { is: "outside" | "askIndia" | "askAirline" | "accepted" } | { is: "older" | "askWhen"; starts: string } | { is: "waiting" } | null {
  const india = it.facts.india?.value;
  if (india === false) return { is: "outside" };
  // One end of the route is a place Haq does not know to be in India, or the airline is
  // not known to be Indian.
  if (india === undefined && (it.places.from || it.places.to || (it.carrier && it.carrier.origin !== "indian"))) return { is: "askIndia" };
  const choice: Choice = ruleFor(eventSpan(it), on);
  if ("starts" in choice) return { is: choice.is === "none" ? "older" : "askWhen", starts: choice.starts };
  if (choice.version.rule !== RULE) return { is: "waiting" }; // a version Haq has no wording for
  if (it.unsure.some(({ fact, quotes }) => fact === "airline" && quotes.length) && String(it.details.airline?.value).includes(":")) return { is: "askAirline" };
  return it.facts.accepted?.value === true ? { is: "accepted" } : null;
}

// `before` is the same problem without the latest message, `it` is the problem with it.
export function compose(before: Case, it: Case, lang: Lang, on = indiaToday()): Result {
  const a = WORDS[lang];
  const t = REPLIES[lang];
  const { wants, status, topic } = it.now;
  const plain = wants === "nothing_specific" && status === "not_said";

  const conflict = openQuestion(it);
  if (conflict) return { body: { covered: false, message: a.whichFact(conflict.from.quote, conflict.to.quote) } };
  // Good news needs no rule, so it is noted for any problem.
  const settled = it.resolved && (wants === "nothing_specific" || wants === "next_step");
  if (settled && (status === "resolved" || wants === "next_step")) return { body: { covered: false, reply: { text: [t.resolved] } } };
  if (!isCovered(it)) {
    if (it.event === "unclear") return { body: { covered: false, message: a.askCancelled }, asks: "cancelled" };
    const why = { maybe: a.maybe, delay: a.delay, denied: a.denied, other: a.notFlight }[it.event as string];
    return { body: { covered: false, ...(why && { message: why }) } };
  }

  const booking = (key: "flightNumber" | "pnr") => (it.unsure.some(({ fact }) => fact === key) ? undefined : (it.details[key]?.value as string | undefined));
  // Only a single day goes in a letter, in the person's own words. "Last week" stays blank.
  const date = isOneDay(it.facts.flightDate?.value) ? it.facts.flightDate!.quote : undefined;
  const details = { flightNumber: booking("flightNumber"), pnr: booking("pnr"), date, carrier: it.carrier, noName: it.noName };
  const facts = factsOf(it);
  // What was not said is stated as a condition: Haq does not take the place or the date for granted.
  const certain = it.facts.india?.value === true && ruleFor(eventSpan(it), on).is === "covers";
  const { answer, requests, paragraphs, missing, namesAmount, needsAirline } = buildAnswer(facts, lang, details, certain ? undefined : a.scope(longDate(RULE_STARTS, lang)));

  // Said out loud, so an established fact never changes without the person seeing it.
  const changes = it.changes.slice(before.changes.length).filter(({ fact }) => !DETAILS.has(fact)).map(({ from, to }) => a.changed(from.quote, to.quote));
  const withoutAirline = (all: Facts) => JSON.stringify({ ...all, airline: undefined });
  const isNew = withoutAirline(factsOf(before)) !== withoutAirline(facts);
  // The airline alone changes only the amount. It brings the full answer again when that is what
  // was open, and otherwise the reply they asked for.
  const opensAmount = namesAmount && plain && it.stage === "first" && it.carrier !== null && factsOf(before).airline !== facts.airline;
  // What they said about the airline is answered once, whatever else the reply is about.
  const claim = it.carrier?.said && it.carrier.said !== before.carrier?.said ? aboutAirline(it.carrier, lang) : it.noName && !before.noName && before.open !== "airline" ? [a.noAirline, a.findAirline] : null;
  const lead = changes.length ? changes : claim ? claim : it.kept ? [t.kept(it.kept.from.quote)] : isNew && isCovered(before) ? [t.added] : [];
  const reply = (parts: Reply, asks?: CaseRecord["asks"]): Result => {
    const askDate = !!parts.letter && !date && !asks; // a letter without its date is not ready
    const askOperator = !!parts.letter && !askDate && !asks && !it.carrier && needsAirline;
    return { body: { covered: false, reply: { ...parts, text: [...lead, ...parts.text, ...(askDate ? [a.askDate] : askOperator ? [a.askOperator] : [])] } }, asks: askDate ? "date" : askOperator ? "operator" : asks };
  };

  // Where to complain and what to keep say nothing about what is owed, so those are always answered.
  const stop = stopFor(it, on);
  if (stop && wants !== "contact" && wants !== "evidence") {
    if (stop.is === "waiting") return { body: { covered: false, waiting: true } };
    if (stop.is === "accepted") return reply({ text: [t.accepted(it.facts.accepted!.quote)], source: `${SOURCE}, paragraph ${RULE.paragraphs.late}`, reviewed: statusOf(RULE).legalReviewCompleted });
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
    return { body: { ...answer, owed: [...changes, answer.owed].join(" ") }, asks: needsAirline ? "operator" : date ? undefined : "date" };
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
      fillIn(a.letterStart, details),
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

  // A refusal at the airport does not open the next step. Only the person can say.
  const goesOn = wants === "contact" || wants === "letter" || wants === "next_step" || (wants === "nothing_specific" && (status === "refused" || status === "no_reply"));
  if (goesOn && it.reported) return reply({ text: [t.askComplained(name)] }, "complained");
  if (unknown && !it.otherAirline && (wants === "contact" || (goesOn && stage !== "first"))) return reply({ text: [askAirline()] }, "airline");

  const whereNow = (): Reply => {
    if (unknown) return { text: [t.noContact] };
    if (stage === "first") return { text: [nextStep, it.complained ? t.waiting : t.after], ...contact };
    return { text: [nextStep, t.reference], ...contact };
  };

  const proceed = (first: string[]): Result => {
    if (stage !== "first") {
      const next = whereNow();
      return reply({ ...next, text: [...first, ...next.text, t.draft], letter: letter(), ...rule });
    }
    if (it.complained) return reply({ text: [...first, t.waiting, t.noDeadline] });
    const ask = !airline && !it.otherAirline;
    const need = missing.length ? [a.need(missing)] : [];
    return reply({ text: [...first, t.begin, ...need, ...(ask ? [askAirline()] : unknown ? [t.noContact] : [])], steps: t.beginSteps, ...contact }, ask ? "airline" : undefined);
  };

  if (wants === "contact") return reply(whereNow());
  if (wants === "letter") return reply({ text: [t.letter[stage], t.draft], letter: letter(), ...(stage === "first" ? {} : contact), ...rule });
  if (wants === "evidence") {
    const steps = [t.proofTicket, t.proofNotice, ...(facts.missedConnection ? [t.proofConnection] : []), ...(facts.contactMissing ? [t.proofContact] : []), ...(facts.extraordinary ? [t.proofCause] : []), t.proofComplaint];
    return reply({ text: [t.evidence], steps });
  }
  if (wants === "explanation") return topic === "process" ? reply({ text: [t.order], steps: t.orderSteps }) : explained();
  if (wants === "next_step") return proceed(status === "refused" ? [t.refused] : status === "no_reply" ? [t.noReply] : status === "complained" ? [t.complained] : []);

  if (status === "refused") return proceed([t.refused]);
  if (status === "no_reply") return proceed([t.noReply]);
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
  return reply({ text: plain && it.kept ? [] : changes.length ? [t.same] : [t.unclear] });

  // Whether the facts given so far lead to compensation at all (3.3.2, 3.3.3, 3.3.4).
  function mayPay() {
    return paragraphs[0] === RULE.paragraphs.late;
  }

  function explained(): Result {
    const ask = topic === "amount" && mayPay() && needsAirline;
    return reply({ text: [...explain(), ...(ask && !it.carrier ? [a.askOperator] : [])], ...rule }, ask ? "operator" : undefined);
  }

  function explain(): string[] {
    const quoted = (fact: "notice" | "cap" | "extraordinary" | "contactMissing") => (it.facts[fact] ? [t.wrote(it.facts[fact]!.quote)] : []);
    if (facts.contactMissing || facts.extraordinary) {
      return [...(facts.contactMissing ? [...quoted("contactMissing"), a.noContact] : []), ...(facts.extraordinary ? [...quoted("extraordinary"), a.extraordinary] : [])];
    }
    const told = facts.notice === "late" ? a.toldLate : facts.notice === "oneDay" ? a.toldOneDay : facts.notice === "twoWeeks" ? a.toldTwoWeeks : null;
    const [first, second, third] = RULE.compensation.map(({ rupees }) => rupees);
    const amount = facts.airline ? (claim ? [] : aboutAirline(it.carrier, lang)) : [t.bands(first, second, third), ...quoted("cap"), ...(facts.cap ? [a.amount(CAPS[lang](facts.cap))] : [])];
    const need = missing.length ? [a.need(missing)] : [];
    const connection = facts.missedConnection && facts.sameTicket === true ? [a.missed] : [];
    const why = [...(told ? [...quoted("notice"), told] : []), ...connection];
    if (mayPay()) return topic === "amount" ? [...why, ...amount, ...need] : [...why, a.compensation, a.exceptions, ...need];
    // Without the facts that decide it, no amount is named as if it were owed.
    return [...why, a.choice, ...(facts.notice && !missing.length ? [a.noExtra] : [a.ifLate, ...need])];
  }
}
