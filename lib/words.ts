// Whether a part is made of the message's own words, in their order. Checked on everything the page sends back.
export function isPartOf(question: string, text: string) {
  const words = question.match(/\S+/gu) ?? [];
  let at = 0;
  return (text.match(/\S+/gu) ?? []).every((word) => {
    while (at < words.length && !words[at].includes(word)) at++;
    return at++ < words.length;
  });
}

// ---------- Where words stand in a message ----------

export type Span = [start: number, end: number]; // in the message exactly as the person wrote it

// The words at these places, in their order, and nothing else.
export const textAt = (question: string, spans: Span[]) => spans.map((span) => question.slice(...span)).join(" ");
export const areSpans = (question: string, spans: Span[]) =>
  spans.length > 0 && spans.every(([start, end], i) => start >= (i ? spans[i - 1][1] : 0) && end > start && end <= question.length);

// Where a quote stands. Quotes are kept in small letters and with other digits, so the places are
// carried over letter by letter. null when the message does not have it.
export function locate(question: string, quote: string, normalize: (text: string) => string): Span | null {
  const wanted = normalize(quote.replace(/…$/u, ""));
  if (!wanted) return null;
  let text = "";
  const at: number[] = []; // for each letter of `text`, where it comes from
  for (const { segment, index } of new Intl.Segmenter().segment(question)) {
    const plain = /^\s+$/u.test(segment) ? (text.endsWith(" ") || !text ? "" : " ") : normalize(segment);
    for (let i = 0; i < plain.length; i++) at.push(index);
    text += plain;
  }
  const from = text.indexOf(wanted);
  if (from < 0) return null;
  const last = at[from + wanted.length - 1];
  const { segment } = new Intl.Segmenter().segment(question).containing(last)!;
  return [at[from], last + segment.length];
}
