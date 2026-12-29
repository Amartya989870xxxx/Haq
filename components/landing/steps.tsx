"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";

// Followed as a plain link, a number adds a place to the history that Next.js does not know, and the back button from
// /app then stops there and shows nothing new. So the page goes to the marker itself. Smooth or not is up to the CSS.
function follow(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // a new tab or window
  event.preventDefault();
  document.querySelector(event.currentTarget.hash)?.scrollIntoView();
}

type Step = { title: string; text: string; sheets: ReactNode[] };

// The section stays in view while the page scrolls past it. That distance is shared equally among the steps, and how
// far the page has come says which one is active, in either direction and however it was scrolled. The numbers are
// links to invisible markers in the middle of each share, so the browser itself does the scrolling.
export function Steps({ steps, children }: { steps: Step[]; children: ReactNode }) {
  const [active, setActive] = useState(0);
  const section = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const count = steps.length;

  useEffect(() => {
    const [outer, inner] = [section.current!, stage.current!];
    function update() {
      const distance = outer.offsetHeight - inner.offsetHeight;
      if (distance <= 0) return; // not shown, as on a phone
      const step = Math.floor((-outer.getBoundingClientRect().top / distance) * count);
      setActive(Math.min(Math.max(step, 0), count - 1));
    }
    // It also runs once at the start, for a page that opens in the middle of the section.
    const resized = new ResizeObserver(update);
    resized.observe(outer);
    resized.observe(inner);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, [count]);

  return (
    <div ref={section} className="steps" style={{ "--count": count } as CSSProperties}>
      <div className="step-markers" aria-hidden="true">
        {steps.map(({ title }, i) => <span key={title} id={`step-${i + 1}`} />)}
      </div>
      <div ref={stage} className="steps-stage">
        {children}
        <nav aria-label="Steps" className="ruler" style={{ "--done": active / (count - 1) } as CSSProperties}>
          {steps.map(({ title }, i) => (
            <a key={title} href={`#step-${i + 1}`} onClick={follow} aria-label={`Step ${i + 1}: ${title}`} aria-current={i === active ? "step" : undefined} data-done={i < active || undefined}>
              <b>{i + 1}</b>
              <span>{title}</span>
            </a>
          ))}
        </nav>
        <ol className="step-cards">
          {steps.map(({ title, text, sheets }, i) => (
            <li key={title} className="step-card" data-state={i === active ? "now" : i < active ? "past" : "next"}>
              <div className="step-words">
                <p className="step-number" aria-hidden="true">{i + 1}</p>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
              <div className="step-scene" aria-hidden="true">
                <div className="sheets">
                  {sheets.map((sheet, j) => <div key={j} className="sheet" style={{ "--j": j } as CSSProperties}>{sheet}</div>)}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
