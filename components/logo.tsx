// Two equal bars inside a speech bubble: you speak, and the scales come out level.
// Same drawing as app/icon.svg.
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0b1433" />
      <path d="M20 13h24a9 9 0 0 1 9 9v15a9 9 0 0 1-9 9H31l-10 8v-8h-1a9 9 0 0 1-9-9V22a9 9 0 0 1 9-9Z" fill="#fbfaf7" />
      <path d="M22.5 24.5h19M22.5 34.5h19" stroke="#ff6a48" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}

// The bubble alone, for dark backgrounds.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="9 11 46 45" className={className} aria-hidden="true">
      <path d="M20 13h24a9 9 0 0 1 9 9v15a9 9 0 0 1-9 9H31l-10 8v-8h-1a9 9 0 0 1-9-9V22a9 9 0 0 1 9-9Z" fill="#fbfaf7" />
      <path d="M22.5 24.5h19M22.5 34.5h19" stroke="#ff6a48" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}
