// Where a cancellation complaint goes, and in what order. Shared by the page and the server.
//
// RULE: a contact goes in only after someone has read it on the airline's own website. Search
// results, directories, other websites and guesses do not count. When unsure, use null.
// Follow the order on the airline's page: `first` is where a new complaint goes. Nodal officers
// and appellate authorities go in `later`, for people who have already used `first`.
// Officers' names are left out on purpose. Re-check these regularly; airlines change them.

export type Airline = {
  id: string;
  name: string;
  // "website" is a form, portal or chat. The airline does not take a first complaint by email.
  first: { by: "email"; email: string } | { by: "website"; url: string };
  // For the same first step. "whatsapp" and "general" say what the airline's page says it is for.
  // A number listed only for a nodal officer does not belong here. null: none was found.
  phone: { numbers: string[]; kind: "complaints" | "general" | "whatsapp" } | null;
  page: string; // the airline's own page where `first` and `phone` were read
  // `phones` are the ones its page lists beside both officers.
  later: { nodal: string; appellate: string; phones: string[]; page: string } | null; // null: not found on its site
  checked: string; // the date all of this was read there
};

export const AIRLINES: Airline[] = [
  {
    id: "indigo",
    name: "IndiGo",
    first: { by: "email", email: "customer.experience@goindigo.in" },
    phone: { numbers: ["0124-4973838", "0124-6173838"], kind: "complaints" },
    page: "https://www.goindigo.in/contact-us.html",
    later: { nodal: "nodalofficer@goindigo.in", appellate: "appellateauthority@goindigo.in", phones: ["0124-4973838", "0124-6173838"], page: "https://www.goindigo.in/contact-us.html" },
    checked: "2026-12-28",
  },
  {
    // The portal gives a Case ID, and says there is no customer support email address.
    id: "air-india",
    name: "Air India",
    first: { by: "website", url: "https://www.airindia.com/in/en/contact-us/customer-support-portal.html" },
    phone: null,
    page: "https://www.airindia.com/in/en/contact-us/grievance-resolution.html",
    later: { nodal: "nodalofficer@airindia.com", appellate: "appellateauthority@airindia.com", phones: [], page: "https://www.airindia.com/in/en/contact-us/grievance-resolution.html" },
    checked: "2026-12-28",
  },
  {
    // Step 1 is its support assistant, on the website, app or WhatsApp. The nodal officer is step 2.
    id: "air-india-express",
    name: "Air India Express",
    first: { by: "website", url: "https://www.airindiaexpress.com/passenger-rights" },
    phone: { numbers: ["+91 63600 12345"], kind: "whatsapp" },
    page: "https://www.airindiaexpress.com/passenger-rights",
    later: { nodal: "nodal@airindiaexpress.com", appellate: "appellate@airindiaexpress.com", phones: [], page: "https://www.airindiaexpress.com/passenger-rights" },
    checked: "2026-12-28",
  },
  {
    // "Share your concerns" comes first. The officers are for concerns that were not resolved.
    id: "akasa",
    name: "Akasa Air",
    first: { by: "website", url: "https://www.akasaair.com/customer-support" },
    phone: { numbers: ["+91 9606 11 21 31"], kind: "general" },
    page: "https://www.akasaair.com/customer-support",
    later: { nodal: "nodalofficer@akasaair.com", appellate: "appellateauthority@akasaair.com", phones: [], page: "https://www.akasaair.com/customer-support" },
    checked: "2026-12-28",
  },
  {
    // Its page gives a phone number only for the officers, so there is none for the first step.
    id: "spicejet",
    name: "SpiceJet",
    first: { by: "email", email: "custrelations@spicejet.com" },
    phone: null,
    page: "https://corporate.spicejet.com/ContactUs.aspx",
    later: { nodal: "nodalofficer@spicejet.com", appellate: "appellateauthority@spicejet.com", phones: ["+91 124-3913939"], page: "https://corporate.spicejet.com/ContactUs.aspx" },
    checked: "2026-12-28",
  },
  {
    // The site does not spell out an order. This is its general customer care address.
    id: "star-air",
    name: "Star Air",
    first: { by: "email", email: "customercare@starair.in" },
    phone: { numbers: ["+91 22 50799555"], kind: "general" },
    page: "https://starair.in/Home/ContactUs",
    later: { nodal: "nodalofficer@starair.in", appellate: "appellateauthority@starair.in", phones: ["080-3542 9000"], page: "https://starair.in/Home/Appellate" },
    checked: "2026-12-28",
  },
  {
    // General support address. No nodal officer was found on its site.
    id: "fly91",
    name: "FLY91",
    first: { by: "email", email: "support@fly91.in" },
    phone: { numbers: ["8668919191"], kind: "general" },
    page: "https://fly91.in/contact-us",
    later: null,
    checked: "2026-12-28",
  },
];

export function findAirline(id: string) {
  return AIRLINES.find((airline) => airline.id === id) ?? null;
}

// The order every complaint follows. Nobody is sent to a later step before the one in front of it.
export const STAGES = ["first", "nodal", "appellate", "airsewa"] as const;
export type Stage = (typeof STAGES)[number];

// The government portal, run by the Ministry of Civil Aviation. Airlines' own pages name it as well.
const AIRSEWA = "https://airsewa.gov.in";

export type Contact = { email: string | null; website: string | null; phone: Airline["phone"]; page: string; checked: string };

// null when Haq has nothing confirmed for this step. Then it says so.
export function contactFor(airlineId: string | null, stage: Stage): Contact | null {
  const airline = airlineId === null ? null : findAirline(airlineId);
  if (stage === "airsewa") return { email: null, website: AIRSEWA, phone: null, page: AIRSEWA, checked: "2026-12-28" };
  if (!airline) return null;
  const { first, later, checked } = airline;
  if (stage === "first") return { email: first.by === "email" ? first.email : null, website: first.by === "website" ? first.url : null, phone: airline.phone, page: airline.page, checked };
  return later && { email: later[stage], website: null, phone: later.phones.length ? { numbers: later.phones, kind: "complaints" } : null, page: later.page, checked };
}
