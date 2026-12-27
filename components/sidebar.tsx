import { ConversationList, type ListProps } from "./conversation-list";
import { Icon } from "./icons";
import { Logo } from "./logo";

type Props = ListProps & {
  open: boolean;
  onHide: () => void;
  onNew: (() => void) | null;
  onGuide: (() => void) | null; // null while recording
};

// Wide screens only; small ones have the drawer. The messages are in the main column.
export function Sidebar({ open, onHide, onNew, onGuide, ...list }: Props) {
  const { t } = list;
  return (
    <aside data-guide="conversations" inert={!open} className={`hidden shrink-0 overflow-hidden bg-cream transition-[width] duration-300 md:block ${open ? "w-72" : "w-0"}`}>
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
          <button type="button" data-guide="new" onClick={onNew} className="surface mb-6 mt-6 flex min-h-11 shrink-0 items-center gap-3 px-4 py-2 font-medium text-navy transition hover:border-blue">
            <Icon name="plus" />
            {t.newQuestion}
          </button>
        )}
        <div className={`flex min-h-0 flex-1 flex-col ${onNew ? "" : "mt-6"}`}>
          <ConversationList {...list} />
        </div>
        <button type="button" onClick={onGuide ?? undefined} disabled={!onGuide} className="mt-4 flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-left font-medium text-navy transition-colors enabled:hover:bg-ivory disabled:opacity-50">
          <Icon name="guide" />
          {t.guide.open}
        </button>
        <p className="shrink-0 px-3 pt-2 text-base leading-snug text-slate">{t.privacy}</p>
      </div>
    </aside>
  );
}
