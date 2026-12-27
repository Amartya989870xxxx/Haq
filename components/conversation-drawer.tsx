import { useEffect, useState, type RefObject } from "react";
import { ConversationList, type ListProps } from "./conversation-list";
import { Icon } from "./icons";
import { Logo } from "./logo";

type Props = ListProps & {
  drawer: RefObject<HTMLDialogElement | null>;
  onNew: (() => void) | null; // null when the open conversation is still blank
  onGuide: (() => void) | null; // null while recording
};

// Small screens only; wide ones have the sidebar. The browser's own dialog keeps focus inside,
// closes on Escape or the back gesture, and returns focus to the menu button.
export function ConversationDrawer({ drawer, onNew, onGuide, ...list }: Props) {
  const { t, canSwitch, onOpen } = list;
  const [visit, setVisit] = useState(0); // closing forgets a half-finished rename or delete

  // Turning a tablet can bring the sidebar back. An open drawer would then block the page unseen.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 48rem)");
    const close = () => wide.matches && drawer.current?.close();
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, [drawer]);

  function leave(then?: (() => void) | null) {
    drawer.current?.close();
    then?.();
  }

  return (
    <dialog
      ref={drawer}
      aria-label={t.conversations}
      className="drawer bg-cream text-charcoal"
      onClick={(e) => e.target === e.currentTarget && leave()} // the dimmed page behind it
      onClose={() => setVisit((now) => now + 1)}
    >
      <div className="flex h-full flex-col p-4">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2.5 text-2xl font-semibold leading-none text-navy">
            <Logo className="size-9 shrink-0" />
            {t.brand}
          </p>
          <button type="button" onClick={() => leave()} aria-label={t.dismiss} className="icon-button">
            <Icon name="close" />
          </button>
        </div>

        <button type="button" onClick={() => leave(onNew)} disabled={!canSwitch} className="mb-6 mt-5 flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-full bg-navy px-5 py-2 font-medium text-white transition-colors enabled:hover:bg-navy-light disabled:opacity-50">
          <Icon name="plus" />
          {t.newQuestion}
        </button>

        <ConversationList key={visit} {...list} onOpen={(id) => leave(() => onOpen(id))} />

        <button type="button" onClick={() => leave(onGuide)} disabled={!onGuide} className="mt-3 flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-left font-medium text-navy transition-colors enabled:hover:bg-ivory disabled:opacity-50">
          <Icon name="guide" />
          {t.guide.open}
        </button>
        <p className="shrink-0 px-3 pt-2 text-base leading-snug text-slate">{t.privacy}</p>
      </div>
    </dialog>
  );
}
