import { useId, useRef, useState } from "react";
import { listed, MAX_NAME, type Conversation } from "@/lib/conversations";
import type { Text } from "@/lib/i18n";
import { Icon } from "./icons";

export type ListProps = {
  t: Text;
  conversations: Conversation[];
  activeId: string;
  canSwitch: boolean; // false while recording
  onOpen: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
};

type Mode = "rename" | "delete";

// One row per conversation, newest first, each with its own menu. Used by the sidebar and the drawer.
export function ConversationList({ t, conversations, activeId, canSwitch, onOpen, onRename, onDelete }: ListProps) {
  const [editing, setEditing] = useState<{ id: string; mode: Mode } | null>(null); // the one row being renamed or deleted
  const [focusRow, setFocusRow] = useState<string | null>(null); // focus goes back to this row's menu button
  const [news, setNews] = useState<"renamed" | "deleted" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = listed(conversations);

  function choose(id: string, mode: Mode) {
    setNews(null);
    setFocusRow(null);
    setEditing({ id, mode });
  }

  function finish(id: string) {
    setEditing(null);
    setFocusRow(id);
  }

  return (
    <nav aria-label={t.conversations} className="flex min-h-0 flex-1 flex-col">
      <h2 ref={heading} tabIndex={-1} className="px-3 text-base text-slate outline-none">{t.conversations}</h2>
      <p role="status" className={news ? "appear px-3 py-1 text-base text-navy" : "sr-only"}>{news ? t[news] : ""}</p>
      <div className="-mx-1 mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
        {rows.length === 0 && <p className="px-2 py-2 text-base text-slate">{t.noConversations}</p>}
        <ul className="space-y-1">
          {rows.map(({ id, title }) => {
            const mode = editing?.id === id && title ? editing.mode : null;
            if (mode === "rename") {
              return (
                <RenameRow
                  key={id}
                  t={t}
                  title={title!}
                  onCancel={() => finish(id)}
                  onSave={(name) => {
                    onRename(id, name);
                    setNews("renamed");
                    finish(id);
                  }}
                />
              );
            }
            if (mode === "delete") {
              return (
                <DeleteRow
                  key={id}
                  t={t}
                  title={title!}
                  onKeep={() => finish(id)}
                  onDelete={() => {
                    onDelete(id);
                    setEditing(null);
                    setNews("deleted");
                    heading.current?.focus();
                  }}
                />
              );
            }
            return (
              <li key={id} className={`group flex items-center rounded-xl transition-colors ${id === activeId ? "bg-ivory font-medium text-navy" : "hover:bg-ivory"}`}>
                <button type="button" onClick={() => onOpen(id)} disabled={!canSwitch} aria-current={id === activeId ? "true" : undefined} title={title ?? undefined} className="min-h-12 min-w-0 flex-1 rounded-xl px-3 py-2 text-left leading-snug">
                  <span className="line-clamp-2 break-words">{title ?? t.newQuestion}</span>
                </button>
                {title && <RowMenu t={t} title={title} disabled={!canSwitch} focus={focusRow === id} onChoose={(chosen) => choose(id, chosen)} />}
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

// The browser's own popover sits above everything, and closes on Escape or a tap elsewhere.
function RowMenu({ t, title, disabled, focus, onChoose }: { t: Text; title: string; disabled: boolean; focus: boolean; onChoose: (mode: Mode) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId(); // the sidebar and the drawer both list the same conversations
  const [open, setOpen] = useState(false);
  const item = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-cream focus-visible:bg-cream";

  function place() {
    const at = button.current!.getBoundingClientRect();
    const box = menu.current!;
    const below = at.bottom + box.offsetHeight + 8 <= window.innerHeight;
    box.style.top = `${below ? at.bottom + 4 : at.top - box.offsetHeight - 4}px`;
    box.style.left = `${Math.max(8, at.right - box.offsetWidth)}px`;
    box.querySelector("button")?.focus();
  }

  function moveFocus(event: React.KeyboardEvent) {
    if (event.key === "Tab") return menu.current!.hidePopover();
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...menu.current!.querySelectorAll("button")];
    const last = items.length - 1;
    const now = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: now === last ? 0 : now + 1, ArrowUp: now <= 0 ? last : now - 1, Home: 0, End: last }[event.key]!;
    items[next].focus();
  }

  return (
    <>
      <button ref={button} type="button" autoFocus={focus} popoverTarget={menuId} disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-label={`${t.options}: ${title}`} className="icon-button">
        <Icon name="more" className="size-6 stroke-3" />
      </button>
      <div
        ref={menu}
        id={menuId}
        popover="auto"
        role="menu"
        aria-label={`${t.options}: ${title}`}
        onKeyDown={moveFocus}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setOpen(opened);
          if (opened) place();
        }}
        className="fixed inset-auto m-0 w-48 rounded-xl border border-line bg-white p-1.5 font-normal text-charcoal shadow-raised"
      >
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => onChoose("rename")} className={item}>
          <Icon name="pencil" />
          {t.rename}
        </button>
        <button type="button" role="menuitem" tabIndex={-1} onClick={() => onChoose("delete")} className={`${item} text-coral-dark`}>
          <Icon name="trash" />
          {t.delete}
        </button>
      </div>
    </>
  );
}

function RenameRow({ t, title, onSave, onCancel }: { t: Text; title: string; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(title);
  return (
    <li>
      <form
        className="appear rounded-2xl border border-blue bg-white p-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onSave(name);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.preventDefault(); // otherwise Escape would close the drawer too
          onCancel();
        }}
      >
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onFocus={(event) => event.target.select()}
          maxLength={MAX_NAME}
          aria-label={t.renameLabel}
          className="min-h-11 w-full rounded-lg border border-line px-3 text-lg outline-none focus:border-slate"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={onCancel} className="min-h-11 flex-1 rounded-full border border-line px-3 font-medium text-navy transition-colors hover:border-blue">{t.cancel}</button>
          <button type="submit" disabled={!name.trim()} className="min-h-11 flex-1 rounded-full bg-navy px-3 font-medium text-white transition-colors enabled:hover:bg-navy-light disabled:opacity-50">{t.save}</button>
        </div>
      </form>
    </li>
  );
}

function DeleteRow({ t, title, onKeep, onDelete }: { t: Text; title: string; onKeep: () => void; onDelete: () => void }) {
  const label = useId();
  return (
    <li
      role="group"
      aria-labelledby={`${label}-question`}
      aria-describedby={`${label}-warning`}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onKeep();
      }}
      className="appear rounded-2xl border border-coral bg-white p-4"
    >
      <p id={`${label}-question`} className="font-semibold text-navy">{t.deleteQuestion}</p>
      <p className="mt-1 line-clamp-2 break-words">{title}</p>
      <p id={`${label}-warning`} className="mt-1 text-base leading-snug text-slate">{t.deleteWarning}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" autoFocus onClick={onKeep} className="min-h-11 flex-1 rounded-full border border-line px-4 font-medium text-navy transition-colors hover:border-blue">{t.keep}</button>
        <button type="button" onClick={onDelete} className="min-h-11 flex-1 rounded-full bg-coral-dark px-4 font-medium text-white transition-opacity hover:opacity-90">{t.delete}</button>
      </div>
    </li>
  );
}
