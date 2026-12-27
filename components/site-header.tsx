import { LANGUAGES, type Language, type Text } from "@/lib/i18n";
import { Icon } from "./icons";
import { Logo } from "./logo";

type Props = {
  t: Text;
  language: Language;
  onLanguage: (language: Language) => void;
  sidebarOpen: boolean;
  onShowSidebar: () => void;
  onMenu: () => void;
  onNew: (() => void) | null; // null when there is nothing to clear
  onGuide: (() => void) | null; // null while recording
};

export function SiteHeader({ t, language, onLanguage, sidebarOpen, onShowSidebar, onMenu, onNew, onGuide }: Props) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-line px-4 md:px-6">
      <button type="button" data-guide="conversations" onClick={onMenu} aria-label={t.openMenu} aria-haspopup="dialog" className="icon-button -ml-2 md:hidden">
        <Icon name="menu" />
      </button>
      {!sidebarOpen && (
        <button type="button" data-guide="conversations" onClick={onShowSidebar} aria-label={t.showSidebar} title={t.showSidebar} className="icon-button hidden md:flex">
          <Icon name="sidebar" />
        </button>
      )}
      <p className={`flex items-center gap-2.5 text-2xl font-semibold leading-none text-navy ${sidebarOpen ? "md:hidden" : ""}`}>
        <Logo className="size-9 shrink-0" />
        {t.brand}
      </p>
      <div className="ml-auto flex items-center gap-2">
        {!sidebarOpen && (
          <button type="button" onClick={onGuide ?? undefined} disabled={!onGuide} aria-label={t.guide.open} title={t.guide.open} className="icon-button hidden disabled:opacity-50 md:flex">
            <Icon name="guide" />
          </button>
        )}
        {onNew && (
          <button type="button" data-guide="new" onClick={onNew} aria-label={t.newQuestion} title={t.newQuestion} className={`icon-button ${sidebarOpen ? "md:hidden" : ""}`}>
            <Icon name="plus" />
          </button>
        )}
        <select aria-label={t.interfaceLanguage} value={language} onChange={(e) => onLanguage(e.target.value as Language)} className="select font-medium text-navy">
          {LANGUAGES.map(({ code, name }) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </select>
      </div>
    </header>
  );
}
