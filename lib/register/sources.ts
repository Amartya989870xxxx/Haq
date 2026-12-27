// The official documents behind Haq's rules. See docs/register.md before changing anything.
// RULE: every field is copied from the document itself or its issuer's own site. Never from
// news, blogs or memory. Unknown means null, and an unread document has `verified: null`.

export type Source = {
  title: string; // the document's own title
  authority: string; // who issued it
  url: string; // on the issuer's own site
  version: string;
  publishedOn: string; // all dates are YYYY-MM-DD
  effectiveFrom: string;
  effectiveUntil: string | null; // null: no end date is known
  retrievedOn: string;
  // Someone opened the official document and read the provisions listed in the rules that use it.
  // This says the text is genuine. It says nothing about how Haq applies it.
  verified: { by: string; on: string } | null;
  citation: string; // how answers and letters name it
};

const sources = {
  "dgca-car-3-m-iv-r4": {
    title: "Civil Aviation Requirements, Section 3 – Air Transport, Series M, Part IV: Facilities to be provided to passengers by airlines due to denied boarding, cancellation of flights and delays in flights",
    authority: "Directorate General of Civil Aviation (DGCA), Government of India",
    url: "https://www.dgca.gov.in/digigov-portal/Upload?attachId=we1PSlOuQhYdHcwKKrm7ew%3D%3D&flag=iframeAttachView",
    version: "Issue I, Revision 4",
    publishedOn: "2023-01-25",
    effectiveFrom: "2023-02-15",
    effectiveUntil: null,
    retrievedOn: "2026-12-28",
    verified: { by: "Claude (AI), full text", on: "2026-12-28" },
    citation: "DGCA Civil Aviation Requirements, Section 3, Series M, Part IV, Revision 4 (25 January 2023)",
  },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof sources;
export const SOURCES: Record<SourceId, Source> = sources;
