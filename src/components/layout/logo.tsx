import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** Official ACL Academy logo (NFR-4.2). Trimmed from public/brand/lg.png: navy for light
 *  backgrounds, the original white for dark ones. Natural size 1057 × 190 (about 5.6 : 1). */
const SIZES = {
  sm: "h-7", // 28 px tall, ~156 px wide: phone header
  md: "h-9", // 36 px tall, ~200 px wide: sidebar, drawer, public header
  lg: "h-11", // 44 px tall, ~245 px wide: sign-in card
} as const;

export function Logo({
  href = "/",
  inverted = false,
  size = "md",
  className,
}: {
  href?: string;
  inverted?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("flex shrink-0 items-center", className)}>
      <Image
        src={inverted ? "/brand/acl-logo-white.png" : "/brand/acl-logo.png"}
        alt="ACL Academy"
        width={1057}
        height={190}
        priority
        className={cn("w-auto", SIZES[size])}
      />
      <span className="sr-only"> home</span>
    </Link>
  );
}
