// Whether a place the person named is in India or abroad. The DGCA rule is for flights within, to or
// from India (1.1, 1.2). A name in neither list is not guessed: Haq asks instead.
import { normalize } from "./facts.ts";

const NAMES =
  "india|bharat|agartala|agatti|agra|ahmedabad|amdavad|aizawl|allahabad|prayagraj|amravati|amritsar|aurangabad|ayodhya|azamgarh|bagdogra|siliguri|bangalore|bengaluru|bareilly|belagavi|belgaum|bellary|ballari|bhavnagar|bhopal|bhubaneswar|bhubaneshwar|bhuj|bidar|bikaner|bilaspur|bokaro|calcutta|kolkata|calicut|kozhikode|chandigarh|chennai|madras|chitrakoot|cochin|kochi|coimbatore|cooch behar|cuddapah|kadapa|darbhanga|dehradun|delhi|new delhi|noida|jewar|deoghar|dharamshala|dharamsala|kangra|dibrugarh|dimapur|diu|durgapur|gaya|goa|dabolim|mopa|gondia|gorakhpur|guntur|guwahati|gwalior|hindon|ghaziabad|hisar|hubli|hubballi|hyderabad|imphal|indore|itanagar|jabalpur|jagdalpur|jaipur|jaisalmer|jalandhar|adampur|jalgaon|jammu|jamnagar|jamshedpur|jeypore|jharsuguda|jodhpur|jorhat|kalaburagi|gulbarga|kandla|kannur|kanpur|keshod|khajuraho|kishangarh|ajmer|kolhapur|kullu|bhuntar|manali|kurnool|kushinagar|leh|ladakh|lilabari|lucknow|ludhiana|madurai|mangalore|mangaluru|mumbai|bombay|navi mumbai|moradabad|mundra|muzaffarpur|mysore|mysuru|nagpur|nanded|nashik|nasik|pakyong|gangtok|pantnagar|pasighat|patna|pondicherry|puducherry|porbandar|port blair|sri vijaya puram|pune|poona|puri|purnea|raipur|rajahmundry|rajkot|ranchi|rewa|rourkela|rupsi|salem|satna|shillong|shimla|shirdi|shivamogga|shimoga|sholapur|solapur|sindhudurg|srinagar|surat|tezpur|tezu|thiruvananthapuram|trivandrum|thoothukudi|tuticorin|tiruchirappalli|trichy|tirupati|udaipur|vadodara|baroda|varanasi|banaras|vidyanagar|vijayawada|visakhapatnam|vizag|hollongi|ziro|" +
  "aligarh|ambikapur|andal|bathinda|chhatrapati sambhajinagar|daman|datia|dhule|faridkot|gaggal|gurgaon|gurugram|halwara|hirasar|kota(?! (?:kinabalu|bharu))|latur|mohali|ozar|pathankot|pithoragarh|puttaparthi|rajamahendravaram|ratnagiri|shamshabad|shravasti|silchar|thanjavur|utkela|vellore|warangal|" +
  "andaman|arunachal pradesh|assam|bihar|chhattisgarh|gujarat|haryana|himachal|jharkhand|karnataka|kashmir|kerala|lakshadweep|maharashtra|manipur|meghalaya|mizoram|nagaland|odisha|rajasthan|sikkim|tamil nadu|telangana|tripura|uttarakhand|" +
  "भारत|इंडिया|दिल्ली|मुंबई|मुम्बई|बॉम्बे|कोलकाता|कलकत्ता|चेन्नई|बेंगलुरु|बेंगलूरु|बैंगलोर|बंगलौर|हैदराबाद|अहमदाबाद|पुणे|गोवा|जयपुर|लखनऊ|पटना|भोपाल|इंदौर|इन्दौर|नागपुर|वाराणसी|बनारस|चंडीगढ़|अमृतसर|श्रीनगर|जम्मू|लेह|गुवाहाटी|भुवनेश्वर|रांची|राँची|रायपुर|देहरादून|कोच्चि|कोचीन|तिरुवनंतपुरम|विशाखापत्तनम|सूरत|राजकोट|वडोदरा|उदयपुर|जोधपुर|आगरा|कानपुर|प्रयागराज|इलाहाबाद|अयोध्या|गोरखपुर|दरभंगा|गया|बागडोगरा|अगरतला|इंफाल|मदुरै|कोयंबटूर|नोएडा|ग्वालियर|जबलपुर|शिरडी|नासिक|औरंगाबाद|मैसूर|तिरुपति|मंगलुरु|विजयवाड़ा|कोल्हापुर|बरेली|देवघर|जमशेदपुर|बीकानेर|जैसलमेर|शिमला|धर्मशाला|शिलांग|पोर्ट ब्लेयर|" +
  "ভারত|ইন্ডিয়া|দিল্লি|দিল্লী|মুম্বাই|মুম্বই|কলকাতা|কোলকাতা|চেন্নাই|বেঙ্গালুরু|ব্যাঙ্গালোর|বাঙ্গালোর|হায়দ্রাবাদ|হায়দরাবাদ|আহমেদাবাদ|পুনে|গোয়া|জয়পুর|লখনউ|পাটনা|ভোপাল|ইন্দোর|নাগপুর|বারাণসী|চণ্ডীগড়|শ্রীনগর|গুয়াহাটি|গৌহাটি|ভুবনেশ্বর|রাঁচি|রায়পুর|দেরাদুন|কোচি|বাগডোগরা|শিলিগুড়ি|আগরতলা|ইম্ফল|দুর্গাপুর|পোর্ট ব্লেয়ার|শিলচর|ডিব্রুগড়|সুরাট|অন্ডাল|কোচবিহার|শিলং|আইজল|ডিমাপুর|লেহ|অমৃতসর|বিশাখাপত্তনম|গয়া|জোরহাট|তেজপুর|জামশেদপুর";
// Airport codes count only in capitals, as people write them. "GOI" is a place, "go" is not.
const CODES = /\b(DEL|BOM|NMI|DXN|BLR|MAA|CCU|HYD|AMD|PNQ|GOI|GOX|COK|TRV|CCJ|CNN|JAI|LKO|PAT|GAU|IXB|BBI|IXR|NAG|IDR|BHO|VNS|ATQ|IXC|SXR|IXJ|IXL|DED|RPR|STV|BDQ|RAJ|UDR|JDH|VTZ|VGA|TIR|IXM|CJB|TRZ|IXE|IXZ|IMF|IXA|DIB|AYJ|GOP|DBR|RDP|HDO|IXD|KNU|AGX|AGR|AJL|KQH|AVR|IXU|BEK|BUP|IXG|BHJ|IXX|BKB|PAB|COH|CDP|DGH|DHM|DMU|GAY|GWL|HSR|HGI|HSS|HBX|JLR|JGB|JSA|JLG|JGA|IXW|JRG|JRH|GBI|IXY|HJR|KLH|KUU|KJB|KBK|IXI|LUH|MYQ|NDC|ISK|PYG|PGH|PNY|PBD|PXN|RJA|REW|RRK|SXV|SHL|SLV|SAG|RQY|IXS|SDW|SSE|TEZ|TEI|TCR)\b/;
const INDIAN = new RegExp(`(?<![\\p{L}\\p{M}])(?:${NAMES.normalize("NFC")})(?![a-z])`, "u");

export const isInIndia = (place: string) => INDIAN.test(normalize(place)) || CODES.test(place);

// Cities and countries people in India often fly to or through.
const ABROAD_NAMES =
  "abu dhabi|amsterdam|athens|auckland|bahrain|bali|bangkok|barcelona|beijing|berlin|birmingham|boston|brussels|cairo|chicago|colombo|copenhagen|dallas|denpasar|dhaka|chittagong|doha|dubai|dublin|frankfurt|geneva|hanoi|helsinki|ho chi minh city|hong kong|istanbul|jakarta|jeddah|johannesburg|kathmandu|kota kinabalu|krabi|kuala lumpur|kuwait|lisbon|london|heathrow|gatwick|los angeles|madrid|male|manchester|manila|mauritius|melbourne|milan|moscow|munich|muscat|nairobi|new york|newark|oslo|paris|perth|phuket|prague|riyadh|rome|san francisco|seattle|seoul|shanghai|sharjah|singapore|stockholm|sydney|tashkent|tbilisi|tokyo|toronto|vancouver|vienna|warsaw|washington|zurich|" +
  "australia|bangladesh|bhutan|canada|china|england|france|germany|indonesia|italy|japan|malaysia|maldives|nepal|oman|qatar|saudi arabia|spain|sri lanka|switzerland|thailand|turkey|uae|uk|usa|vietnam|" +
  "पेरिस|लंदन|दुबई|दोहा|अबू धाबी|शारजाह|सिंगापुर|बैंकॉक|न्यूयॉर्क|टोरंटो|काठमांडू|कोलंबो|ढाका|रोम|फ्रैंकफर्ट|मस्कट|रियाद|जेद्दा|कुआलालंपुर|हांगकांग|टोक्यो|सिडनी|मेलबर्न|नेपाल|अमेरिका|कनाडा|थाईलैंड|" +
  "প্যারিস|লন্ডন|দুবাই|দোহা|আবু ধাবি|শারজাহ|সিঙ্গাপুর|ব্যাংকক|নিউ ইয়র্ক|টরন্টো|কাঠমান্ডু|কলম্বো|ঢাকা|চট্টগ্রাম|রোম|ফ্রাঙ্কফুর্ট|মাস্কাট|কুয়ালালামপুর|হংকং|টোকিও|সিডনি|বাংলাদেশ|নেপাল|আমেরিকা|কানাডা|থাইল্যান্ড";
const ABROAD_CODES = /\b(LHR|LGW|CDG|ORY|FRA|MUC|AMS|FCO|ZRH|IST|DXB|DWC|AUH|SHJ|DOH|MCT|BAH|KWI|RUH|JED|SIN|KUL|BKK|DMK|HKT|DPS|HKG|DAC|KTM|CMB|MLE|JFK|EWR|SFO|ORD|YYZ|YVR|SYD|MEL|NRT|HND)\b/;
// The whole name has to match, with at most the word "airport" or a terminal after it.
const ABROAD = new RegExp(`^(?:${ABROAD_NAMES.normalize("NFC")})(?:,? (?:airport|heathrow|gatwick|city|t\\d|terminal \\d))*$`, "u");

export const isAbroad = (place: string) => !isInIndia(place) && (ABROAD.test(normalize(place).trim()) || ABROAD_CODES.test(place));

// ---------- Whether two names are the same place ----------

// One line for each place, in the spellings and scripts people use. Only for telling two flights
// apart: a place that is not here is compared by its name, and never across two scripts.
const SAME_PLACE = `new delhi|delhi|नई दिल्ली|दिल्ली|দিল্লি|দিল্লী|DEL
navi mumbai|mumbai|bombay|मुंबई|मुम्बई|बॉम्बे|মুম্বাই|মুম্বই|BOM|NMI
kolkata|calcutta|कोलकाता|कलकत्ता|কলকাতা|কোলকাতা|CCU
chennai|madras|चेन्नई|চেন্নাই|MAA
bengaluru|bangalore|blore|बेंगलुरु|बेंगलूरु|बैंगलोर|बंगलौर|বেঙ্গালুরু|ব্যাঙ্গালোর|বাঙ্গালোর|BLR
hyderabad|हैदराबाद|হায়দ্রাবাদ|হায়দরাবাদ|HYD
ahmedabad|amdavad|अहमदाबाद|আহমেদাবাদ|AMD
pune|poona|पुणे|পুনে|PNQ
goa|dabolim|mopa|गोवा|গোয়া|GOI|GOX
jaipur|जयपुर|জয়পুর|JAI
lucknow|लखनऊ|লখনউ|LKO
patna|पटना|পাটনা|PAT
bhopal|भोपाल|ভোপাল|BHO
indore|इंदौर|इन्दौर|ইন্দোর|IDR
nagpur|नागपुर|নাগপুর|NAG
varanasi|banaras|वाराणसी|बनारस|বারাণসী|VNS
chandigarh|चंडीगढ़|চণ্ডীগড়|IXC
amritsar|अमृतसर|অমৃতসর|ATQ
srinagar|श्रीनगर|শ্রীনগর|SXR
jammu|जम्मू|জম্মু|IXJ
leh|लेह|লেহ|IXL
guwahati|gauhati|गुवाहाटी|গুয়াহাটি|গৌহাটি|GAU
bhubaneswar|bhubaneshwar|भुवनेश्वर|ভুবনেশ্বর|BBI
ranchi|रांची|राँची|রাঁচি|IXR
raipur|रायपुर|রায়পুর|RPR
dehradun|देहरादून|দেরাদুন|DED
kochi|cochin|कोच्चि|कोचीन|কোচি|COK
thiruvananthapuram|trivandrum|तिरुवनंतपुरम|তিরুবনন্তপুরম|TRV
visakhapatnam|vizag|विशाखापत्तनम|বিশাখাপত্তনম|VTZ
surat|सूरत|সুরাট|STV
rajkot|राजकोट|রাজকোট|RAJ
vadodara|baroda|वडोदरा|ভদোদরা|BDQ
udaipur|उदयपुर|উদয়পুর|UDR
jodhpur|जोधपुर|যোধপুর|JDH
agra|आगरा|আগ্রা|AGR
kanpur|कानपुर|কানপুর|KNU
prayagraj|allahabad|प्रयागराज|इलाहाबाद|প্রয়াগরাজ|এলাহাবাদ|IXD
ayodhya|अयोध्या|অযোধ্যা|AYJ
gorakhpur|गोरखपुर|গোরক্ষপুর|GOP
darbhanga|दरभंगा|দারভাঙ্গা|DBR
gaya|गया|গয়া|GAY
bagdogra|siliguri|बागडोगरा|বাগডোগরা|শিলিগুড়ি|IXB
agartala|अगरतला|আগরতলা|IXA
imphal|इंफाल|ইম্ফল|IMF
madurai|मदुरै|মাদুরাই|IXM
coimbatore|कोयंबटूर|কোয়েম্বাটুর|CJB
mangaluru|mangalore|मंगलुरु|ম্যাঙ্গালোর|IXE
port blair|sri vijaya puram|पोर्ट ब्लेयर|পোর্ট ব্লেয়ার|IXZ
shillong|शिलांग|শিলং|SHL
durgapur|andal|दुर्गापुर|দুর্গাপুর|অন্ডাল|RDP
dubai|दुबई|দুবাই|DXB|DWC
abu dhabi|अबू धाबी|আবু ধাবি|AUH
doha|दोहा|দোহা|DOH
london|heathrow|gatwick|लंदन|লন্ডন|LHR|LGW
paris|पेरिस|প্যারিস|CDG|ORY
singapore|सिंगापुर|সিঙ্গাপুর|SIN
bangkok|बैंकॉक|ব্যাংকক|BKK|DMK
kathmandu|काठमांडू|কাঠমান্ডু|KTM
dhaka|ढाका|ঢাকা|DAC
colombo|कोलंबो|কলম্বো|CMB`.normalize("NFC").split("\n").map((line, id) => {
  const names = line.split("|");
  const codes = names.filter((name) => /^[A-Z]{3}$/.test(name));
  // "गया" is also "went", and "leh" is short, so in running text a place needs its own boundaries.
  return { id: `#${id}`, name: new RegExp(`(?<![\\p{L}\\p{M}])(?:${names.filter((name) => !codes.includes(name)).join("|")})(?![a-z])`, "u"), code: new RegExp(`\\b(?:${codes.join("|")})\\b`) };
});
const scriptOf = (text: string) => (/[a-z]/.test(text) ? "a" : /[\u0900-\u097f]/.test(text) ? "h" : "b");

// true, false, or null when Haq cannot tell, such as an unlisted town in two scripts.
export function samePlace(one: string, other: string): boolean | null {
  const [a, b] = [one, other].map((place) => ({ text: normalize(place), id: SAME_PLACE.find(({ name, code }) => name.test(normalize(place)) || code.test(place))?.id }));
  if (a.id && b.id) return a.id === b.id;
  if (a.text === b.text || a.text.startsWith(b.text) || b.text.startsWith(a.text)) return true;
  return scriptOf(a.text) === scriptOf(b.text) ? false : null;
}

// Every listed place that a text names.
export const placesIn = (text: string) => SAME_PLACE.filter(({ name, code }) => name.test(normalize(text).replace(/(?:हो|कर|दिया|किया|भेजा|मिल|चला|आ|रह) गया/gu, " ")) || code.test(text)).map(({ id }) => id);
