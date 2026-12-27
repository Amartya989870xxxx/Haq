// Where a cancellation complaint can be emailed. Shared by the page and the server.
//
// RULE: `email` is filled in only after someone has read it on the airline's own website.
// Search results, other websites and guesses do not count. When unsure, leave it null: the
// draft's "To" stays empty and the page says so. Re-check these regularly; airlines change them.
export type Airline = {
  id: string;
  name: string;
  email: string | null;
  page: string; // the airline's own page: where the address was read, or where to look for it
  checked: string | null; // date the address was read there
};

export const AIRLINES: Airline[] = [
  // Page could not be opened by our checker, so no address has been confirmed.
  { id: "indigo", name: "IndiGo", email: null, page: "https://www.goindigo.in/contact-us.html", checked: null },
  { id: "air-india", name: "Air India", email: null, page: "https://www.airindia.com/in/en/contact-us/grievance-resolution.html", checked: null },
  // Listed as the Nodal Officer.
  { id: "air-india-express", name: "Air India Express", email: "nodal@airindiaexpress.com", page: "https://www.airindiaexpress.com/tnc", checked: "2026-12-27" },
  // Listed as Level 1, Nodal Officer, for this DGCA rule.
  { id: "akasa", name: "Akasa Air", email: "nodalofficer@akasaair.com", page: "https://www.akasaair.com/contact-us", checked: "2026-12-27" },
  // The page says to write to this address first, before its Nodal Officer.
  { id: "spicejet", name: "SpiceJet", email: "custrelations@spicejet.com", page: "https://corporate.spicejet.com/ContactUs.aspx", checked: "2026-12-27" },
  // General customer care addresses.
  { id: "star-air", name: "Star Air", email: "customercare@starair.in", page: "https://starair.in/contact-us", checked: "2026-12-27" },
  { id: "fly91", name: "FLY91", email: "support@fly91.in", page: "https://fly91.in/contact-us", checked: "2026-12-27" },
];

export const OTHER_AIRLINE = "other";

export function findAirline(id: string) {
  return AIRLINES.find((airline) => airline.id === id) ?? null;
}
