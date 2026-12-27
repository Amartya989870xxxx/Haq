import type { Text } from "@/lib/i18n";
import { MAX_SECONDS } from "@/lib/use-recorder";
import { Icon } from "./icons";

// `large` is the first thing a new person sees. Later it shrinks beside the text box.
export function MicButton({ label, large, quiet, disabled, onClick }: { label: string; large: boolean; quiet: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-guide="voice"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-2 font-semibold text-navy transition disabled:opacity-50 ${
        large ? "min-h-16 w-full rounded-2xl text-xl" : "min-h-11 rounded-full px-4"
      } ${quiet ? "border border-line bg-white enabled:hover:border-blue" : "bg-coral enabled:hover:bg-coral-light"}`}
    >
      <Icon name="mic" className={large ? "size-7" : "size-5"} />
      <span className={large ? "" : "max-[359px]:sr-only"}>{label}</span>
    </button>
  );
}

export function RecordingPanel({ t, secondsLeft, onStop }: { t: Text; secondsLeft: number; onStop: () => void }) {
  return (
    <div className="p-2">
      <div className="flex items-start justify-between gap-4 px-1">
        <p role="status" className="flex items-start gap-3 text-lg font-medium text-navy">
          <span className="pulse mt-2 size-3 shrink-0 rounded-full bg-coral" />
          {t.listening}
        </p>
        <p className="shrink-0 pt-0.5 tabular-nums text-slate">{t.secondsLeft(secondsLeft)}</p>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-cream">
        <div className="h-full origin-left bg-coral transition-transform duration-1000 ease-linear" style={{ transform: `scaleX(${secondsLeft / MAX_SECONDS})` }} />
      </div>
      <button type="button" autoFocus onClick={onStop} className="mt-4 flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-navy text-xl font-semibold text-white transition-colors hover:bg-navy-light">
        <span className="size-4 rounded-sm bg-white" />
        {t.finish}
      </button>
    </div>
  );
}
