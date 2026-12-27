import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import { moveGuide, placeCard, spotlight, type GuideKey } from "@/lib/guide";
import type { Text } from "@/lib/i18n";
import { Logo } from "./logo";

type Props = {
  t: Text;
  steps: { key: GuideKey }[];
  index: number;
  onMove: (index: number) => void;
  onEnd: () => void;
};

// The same part of the page can exist twice (sidebar and header, or a hidden conversation).
function findTarget(key: GuideKey) {
  return [...document.querySelectorAll<HTMLElement>(`[data-guide="${key}"]`)].find((element) => {
    const { width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 && !element.closest("[inert]");
  });
}

// Dims the page and lights up one thing at a time. The browser's own dialog keeps focus here,
// closes on Escape, and makes sure nothing underneath can be pressed by accident.
export function Guide({ t, steps, index, onMove, onEnd }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const { key } = steps[index];
  const last = index === steps.length - 1;

  const arrange = useEffectEvent((scroll: boolean) => {
    if (!light.current || !card.current) return;
    const view = { width: window.innerWidth, height: window.innerHeight };
    const size = { width: card.current.offsetWidth, height: card.current.offsetHeight };
    const PAD = 6;
    const target = findTarget(key);
    let spot = { top: view.height / 2, left: view.width / 2, width: 0, height: 0 };
    if (target) {
      const scroller = target.closest("main");
      if (scroll && scroller) {
        const tall = (view.height - target.offsetHeight) / 2 < size.height + 40; // the card would not fit beside it
        target.scrollIntoView({ block: tall ? "start" : "center", behavior: "instant" });
      }
      const area = scroller?.getBoundingClientRect() ?? { top: 0, left: 0, ...view };
      spot = spotlight(target.getBoundingClientRect(), area, view, size);
      spot = { top: spot.top - PAD, left: spot.left - PAD, width: spot.width + PAD * 2, height: spot.height + PAD * 2 };
    }
    const place = placeCard(spot, size, view);
    Object.assign(light.current.style, {
      top: `${spot.top}px`,
      left: `${spot.left}px`,
      width: `${spot.width}px`,
      height: `${spot.height}px`,
    });
    Object.assign(card.current.style, { top: `${place.top}px`, left: `${place.left}px` });
  });

  useLayoutEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
    arrange(true);
  }, [key]);

  useEffect(() => {
    const again = () => arrange(false);
    window.addEventListener("resize", again);
    document.fonts.ready.then(again);
    return () => window.removeEventListener("resize", again);
  }, []);

  function move(by: 1 | -1) {
    const next = moveGuide(index, by, steps.length);
    if (next === null) dialog.current!.close();
    else onMove(next);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="guide-title"
      aria-describedby="guide-text"
      onClose={onEnd}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" && !last) move(1);
        if (event.key === "ArrowLeft") move(-1);
      }}
      className="guide text-charcoal"
    >
      <div ref={light} className="guide-light" />
      <div ref={card} className="guide-card">
        <div className="flex items-center gap-3">
          <Logo className="size-10 shrink-0" />
          <p className="text-base text-slate">{t.guide.count(index + 1, steps.length)}</p>
          {!last && (
            <button type="button" onClick={() => dialog.current!.close()} className="-mr-2 ml-auto min-h-11 rounded-full px-3 text-base text-slate underline-offset-4 hover:text-navy hover:underline">
              {t.guide.skip}
            </button>
          )}
        </div>
        <div aria-live="polite" className="mt-2">
          <h2 id="guide-title" className="text-xl font-semibold leading-snug text-navy">{t.guide.steps[key].title}</h2>
          <p id="guide-text" className="mt-1 leading-snug">{t.guide.steps[key].text}</p>
        </div>
        <div className="mt-4 flex gap-2">
          {index > 0 && (
            <button type="button" onClick={() => move(-1)} className="min-h-11 rounded-full border border-line px-5 font-medium text-navy transition-colors hover:border-blue">
              {t.guide.back}
            </button>
          )}
          <button type="button" autoFocus onClick={() => move(1)} className="min-h-11 flex-1 rounded-full bg-navy px-5 font-medium text-white transition-colors hover:bg-navy-light">
            {last ? t.guide.done : t.guide.next}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function GuideInvite({ t, onStart, onLater }: { t: Text; onStart: () => void; onLater: () => void }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-blue-light py-3 pl-4 pr-3">
      <p className="min-w-52 flex-1 leading-snug text-navy">{t.guide.invite}</p>
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={onStart} className="min-h-11 rounded-full bg-navy px-5 font-medium text-white transition-colors hover:bg-navy-light">{t.guide.start}</button>
        <button type="button" onClick={onLater} className="min-h-11 rounded-full px-4 text-slate underline-offset-4 hover:text-navy hover:underline">{t.guide.later}</button>
      </div>
    </div>
  );
}
