"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type Step = { title: string; text: string; sheets: ReactNode[] };

// The section stays in view while the page scrolls through five invisible markers, one per step.
export function Steps({ steps, children }: { steps: Step[]; children: ReactNode }) {
  const [active, setActive] = useState(0);
  const markers = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const items = [...markers.current!.children];
    const watcher = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && setActive(items.indexOf(entry.target))),
      { rootMargin: "-50% 0px -50% 0px" },
    );
    items.forEach((item) => watcher.observe(item));
    return () => watcher.disconnect();
  }, []);

  return (
    <div className="steps" style={{ "--count": steps.length } as CSSProperties}>
      <div ref={markers} className="step-markers" aria-hidden="true">
        {steps.map(({ title }, i) => <span key={title} id={`step-${i + 1}`} />)}
      </div>
      <div className="steps-stage">
        {children}
        <nav aria-label="Steps" className="ruler" style={{ "--done": active / (steps.length - 1) } as CSSProperties}>
          {steps.map(({ title }, i) => (
            <a key={title} href={`#step-${i + 1}`} aria-label={`Step ${i + 1}: ${title}`} aria-current={i === active ? "step" : undefined} data-done={i < active || undefined}>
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
