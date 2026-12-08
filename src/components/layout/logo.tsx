import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * PLACEHOLDER mark until ACL supplies the official logo file (NFR-4.2).
 * Replace the <svg> with next/image pointing at public/brand/acl-logo.svg.
 */
export function Logo({
  href = "/",
  inverted = false,
  className,
}: {
  href?: string;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2.5", className)}
      aria-label="ACL Academy home"
    >
      <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden>
        <rect width="40" height="40" rx="10" className={inverted ? "fill-white" : "fill-primary"} />
        <text
          x="20"
          y="21"
          textAnchor="middle"
          dominantBaseline="central"
          className={cn(
            "font-sans text-[13px] font-bold",
            inverted ? "fill-primary" : "fill-white",
          )}
        >
          ACL
        </text>
        <rect x="9" y="30" width="22" height="3" rx="1.5" className="fill-accent" />
      </svg>
      <span className={cn("leading-tight", inverted ? "text-white" : "text-primary")}>
        <span className="block font-display text-sm font-extrabold tracking-wide">ACL Academy</span>
        <span className={cn("block text-[11px]", inverted ? "text-primary-100" : "text-muted")}>
          Quantity Surveying
        </span>
      </span>
    </Link>
  );
}
