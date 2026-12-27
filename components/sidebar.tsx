import { listed, type Conversation } from "@/lib/conversations";
import type { Text } from "@/lib/i18n";
import { Icon } from "./icons";
import { Logo } from "./logo";

type Props = {
  t: Text;
  open: boolean;
  conversations: Conversation[];
  activeId: string;
  canSwitch: boolean;
  onHide: () => void;
  onNew: (() => void) | null;
  onOpen: (id: string) => void;
};

// Wide screens only; small ones have the drawer. One row per conversation, newest first. Their messages are in the main column.
export function Sidebar({ t, open, conversations, activeId, canSwitch, onHide, onNew, onOpen }: Props) {
  const rows = listed(conversations);
  return (
    <aside inert={!open} className={`hidden shrink-0 overflow-hidden bg-cream transition-[width] duration-300 md:block ${open ? "w-72" : "w-0"}`}>
      <div className="flex h-full w-72 flex-col border-r border-line p-4">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2.5 text-2xl font-semibold leading-none text-navy">
            <Logo className="size-9 shrink-0" />
            {t.brand}
          </p>
          <button type="button" onClick={onHide} aria-label={t.hideSidebar} title={t.hideSidebar} className="icon-button">
            <Icon name="sidebar" />
          </button>
        </div>
        <p className="mt-3 text-base text-slate">{t.tagline}</p>

        {onNew && (
          <button type="button" onClick={onNew} className="surface mt-6 flex min-h-11 items-center gap-3 px-4 py-2 font-medium text-navy transition hover:border-blue">
            <Icon name="plus" />
            {t.newQuestion}
          </button>
        )}
        {rows.length > 0 && (
          <nav aria-label={t.conversations} className="mt-6 min-h-0 flex-1 overflow-y-auto">
            <h2 className="px-3 text-base text-slate">{t.conversations}</h2>
            <ul className="mt-1">
              {rows.map(({ id, title }) => (
                <li key={id}>
                  <button type="button" onClick={() => onOpen(id)} disabled={!canSwitch} aria-current={id === activeId ? "true" : undefined} className="block min-h-11 w-full truncate rounded-xl px-3 py-2 text-left text-charcoal transition-colors hover:bg-ivory aria-[current=true]:bg-ivory aria-[current=true]:font-medium">
                    {title ?? t.newQuestion}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <p className="mt-auto pt-6 text-base leading-snug text-slate">{t.privacy}</p>
      </div>
    </aside>
  );
}
