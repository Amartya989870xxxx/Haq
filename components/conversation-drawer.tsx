import { useEffect, useState, type RefObject } from "react";
import { listed, type Conversation } from "@/lib/conversations";
import type { Text } from "@/lib/i18n";
import { Icon } from "./icons";
import { Logo } from "./logo";

type Props = {
  t: Text;
  drawer: RefObject<HTMLDialogElement | null>;
  conversations: Conversation[];
  activeId: string;
  canSwitch: boolean; // false while recording
  onNew: (() => void) | null; // null when the open conversation is still blank
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
};

// Small screens only; wide ones have the sidebar. The browser's own dialog keeps focus inside,
// closes on Escape or the back gesture, and returns focus to the menu button.
export function ConversationDrawer({ t, drawer, conversations, activeId, canSwitch, onNew, onOpen, onDelete }: Props) {
  const [confirming, setConfirming] = useState<string | null>(null); // the row asking "delete this?"
  const [kept, setKept] = useState<string | null>(null); // focus goes back to this row's delete button
  const [deleted, setDeleted] = useState(false);
  const rows = listed(conversations);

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
      aria-labelledby="drawer-title"
      className="drawer bg-cream text-charcoal"
      onClick={(e) => e.target === e.currentTarget && leave()} // the dimmed page behind it
      onClose={() => {
        setConfirming(null);
        setKept(null);
        setDeleted(false);
      }}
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

        <button type="button" onClick={() => leave(onNew)} disabled={!canSwitch} className="mt-5 flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-full bg-navy px-5 py-2 font-medium text-white transition-colors enabled:hover:bg-navy-light disabled:opacity-50">
          <Icon name="plus" />
          {t.newQuestion}
        </button>

        <h2 id="drawer-title" tabIndex={-1} className="mt-6 px-3 text-base text-slate outline-none">{t.conversations}</h2>
        <p role="status" className={deleted ? "appear px-3 py-1 text-base text-navy" : "sr-only"}>{deleted ? t.deleted : ""}</p>

        <div className="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
          {rows.length === 0 && <p className="px-2 py-2 text-slate">{t.noConversations}</p>}
          <ul className="space-y-1">
            {rows.map(({ id, title }) =>
              confirming === id ? (
                <li key={id} role="group" aria-labelledby={`delete-${id}`} aria-describedby={`warning-${id}`} className="appear rounded-2xl border border-terracotta bg-white p-4">
                  <p id={`delete-${id}`} className="font-semibold text-navy">{t.deleteQuestion}</p>
                  <p className="mt-1 line-clamp-2 break-words">{title}</p>
                  <p id={`warning-${id}`} className="mt-1 text-base leading-snug text-slate">{t.deleteWarning}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        setConfirming(null);
                        setKept(id);
                      }}
                      className="min-h-11 flex-1 rounded-full border border-line px-4 font-medium text-navy transition-colors hover:border-blue"
                    >
                      {t.keep}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(id);
                        setConfirming(null);
                        setDeleted(true);
                        document.getElementById("drawer-title")?.focus();
                      }}
                      className="min-h-11 flex-1 rounded-full bg-terracotta-dark px-4 font-medium text-white transition-opacity hover:opacity-90"
                    >
                      {t.delete}
                    </button>
                  </div>
                </li>
              ) : (
                <li key={id} className={`flex items-center rounded-xl transition-colors ${id === activeId ? "bg-ivory font-medium text-navy" : "hover:bg-ivory"}`}>
                  <button type="button" onClick={() => leave(() => onOpen(id))} disabled={!canSwitch} aria-current={id === activeId ? "true" : undefined} className="min-h-12 min-w-0 flex-1 rounded-xl px-3 py-2 text-left leading-snug">
                    <span className="line-clamp-2 break-words">{title ?? t.newQuestion}</span>
                  </button>
                  {title && (
                    <button
                      type="button"
                      autoFocus={kept === id}
                      onClick={() => {
                        setDeleted(false);
                        setConfirming(id);
                      }}
                      disabled={!canSwitch}
                      aria-label={`${t.delete}: ${title}`}
                      className="icon-button text-slate"
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </li>
              ),
            )}
          </ul>
        </div>
        <p className="pt-4 text-base leading-snug text-slate">{t.privacy}</p>
      </div>
    </dialog>
  );
}
