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
  page: string; // the airline's own page where `first` was read
  later: { nodal: string; appellate: string; page: string } | null; // null: not found on its site
  checked: string; // the date all of this was read there
};

export const AIRLINES: Airline[] = [
  {
    id: "indigo",
    name: "IndiGo",
    first: { by: "email", email: "customer.experience@goindigo.in" },
    page: "https://www.goindigo.in/contact-us.html",
    later: { nodal: "nodalofficer@goindigo.in", appellate: "appellateauthority@goindigo.in", page: "https://www.goindigo.in/contact-us.html" },
    checked: "2026-12-28",
  },
  {
    // The portal gives a Case ID, and says there is no customer support email address.
    id: "air-india",
    name: "Air India",
    first: { by: "website", url: "https://www.airindia.com/in/en/contact-us/customer-support-portal.html" },
    page: "https://www.airindia.com/in/en/contact-us/grievance-resolution.html",
    later: { nodal: "nodalofficer@airindia.com", appellate: "appellateauthority@airindia.com", page: "https://www.airindia.com/in/en/contact-us/grievance-resolution.html" },
    checked: "2026-12-28",
  },
  {
    // Step 1 is its support assistant, on the website, app or WhatsApp. The nodal officer is step 2.
    id: "air-india-express",
    name: "Air India Express",
    first: { by: "website", url: "https://www.airindiaexpress.com/passenger-rights" },
    page: "https://www.airindiaexpress.com/passenger-rights",
    later: { nodal: "nodal@airindiaexpress.com", appellate: "appellate@airindiaexpress.com", page: "https://www.airindiaexpress.com/passenger-rights" },
    checked: "2026-12-28",
  },
  {
    // "Share your concerns" comes first. The officers are for concerns that were not resolved.
    id: "akasa",
    name: "Akasa Air",
    first: { by: "website", url: "https://www.akasaair.com/customer-support" },
    page: "https://www.akasaair.com/customer-support",
    later: { nodal: "nodalofficer@akasaair.com", appellate: "appellateauthority@akasaair.com", page: "https://www.akasaair.com/customer-support" },
    checked: "2026-12-28",
  },
  {
    id: "spicejet",
    name: "SpiceJet",
    first: { by: "email", email: "custrelations@spicejet.com" },
    page: "https://corporate.spicejet.com/ContactUs.aspx",
    later: { nodal: "nodalofficer@spicejet.com", appellate: "appellateauthority@spicejet.com", page: "https://corporate.spicejet.com/ContactUs.aspx" },
    checked: "2026-12-28",
  },
  {
    // The site does not spell out an order. This is its general customer care address.
    id: "star-air",
    name: "Star Air",
    first: { by: "email", email: "customercare@starair.in" },
    page: "https://starair.in/Home/ContactUs",
    later: { nodal: "nodalofficer@starair.in", appellate: "appellateauthority@starair.in", page: "https://starair.in/Home/Appellate" },
    checked: "2026-12-28",
  },
  {
    // General support address. No nodal officer was found on its site.
    id: "fly91",
    name: "FLY91",
    first: { by: "email", email: "support@fly91.in" },
    page: "https://fly91.in/contact-us",
    later: null,
    checked: "2026-12-28",
  },
];

export function findAirline(id: string) {
  return AIRLINES.find((airline) => airline.id === id) ?? null;
}
