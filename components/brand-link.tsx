import Link from "next/link";
import { Logo } from "./logo";

// The logo and name at the top of a page. They lead to the landing page.
export function BrandLink({ name, className = "", onClick }: { name: string; className?: string; onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} className={`flex min-h-11 items-center gap-2.5 text-2xl font-semibold leading-none text-navy ${className}`}>
      <Logo className="size-9 shrink-0" />
      {name}
    </Link>
  );
}
