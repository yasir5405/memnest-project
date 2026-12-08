import Link from "next/link";

import { cn } from "@/lib/utils";

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-baseline gap-0.5 rounded-md font-serif text-2xl leading-none text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
      aria-label="Memnest home"
    >
      memnest
      <span aria-hidden className="inline-block size-1.5 translate-y-[-1px] rounded-full bg-primary" />
    </Link>
  );
}
