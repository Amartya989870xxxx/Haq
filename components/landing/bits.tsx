import type { CSSProperties, ReactNode } from "react";
import SAMPLE from "@/lib/guide-sample.json";
import type { Language } from "@/lib/i18n";

export function Flaps({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`flaps ${className}`}>
      <span className="sr-only">{text}</span>
      {[...text].map((letter, i) => <span key={i} aria-hidden="true" style={{ "--i": i } as CSSProperties}>{letter === " " ? "\u00a0" : letter}</span>)}
    </span>
  );
}

export function Wave() {
  return (
    <span className="wave" aria-hidden="true">
      {[5, 9, 14, 8, 16, 11, 6, 13, 9, 5].map((height, i) => <span key={i} style={{ height: height * 2, "--i": i } as CSSProperties} />)}
    </span>
  );
}

// The real letter from Haq's own example, with the parts to fill in marked.
export function Letter({ lines, language = "en" }: { lines: number; language?: Language }) {
  return SAMPLE[language].answer.complaint.split("\n\n").slice(0, lines).map((paragraph) => (
    <p key={paragraph}>
      {paragraph.split(/(\[[^\]]+\])/).map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-highlight px-0.5 text-charcoal">{part}</mark> : part))}
    </p>
  ));
}

const STROKES = {
  marker: "M2 11C60 8 140 13 198 9",
  circle: "M150 3C90-1 8 1 4 10S60 21 120 19 199 14 196 8 140 0 92 3",
  line: "M2 15C40 12 80 17 120 14S180 13 198 15",
};

// Words marked by hand. Coral is the colour of the person using Haq: their voice, and their pen.
export function Pen({ stroke, children }: { stroke: keyof typeof STROKES; children: ReactNode }) {
  return (
    <span className="pen" data-stroke={stroke}>
      <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true"><path d={STROKES[stroke]} /></svg>
      {children}
    </span>
  );
}

// Words that come into focus as they are scrolled into view. Without support they are simply there.
export function Focus({ children }: { children: string }) {
  return children.split(" ").map((word, i) => <span key={i} className="focus-word">{word} </span>);
}

export function Heading({ strong, quiet, className = "", id }: { strong: string; quiet: string; className?: string; id?: string }) {
  return <h2 id={id} className={`title rise ${className}`}>{strong} <span className="quiet">{quiet}</span></h2>;
}
