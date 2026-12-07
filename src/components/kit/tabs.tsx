"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

export interface TabItem {
  value: string;
  label: string;
  count?: number;
  /** When set the tab is a link (route-based tabs); otherwise it calls onValueChange. */
  href?: string;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onValueChange?: (value: string) => void;
  className?: string;
  "aria-label"?: string;
}

function Tabs({
  items,
  value,
  onValueChange,
  className,
  variant,
  ...rest
}: TabsProps & { variant: "pill" | "underline" }) {
  const isLinks = items.some((i) => i.href);
  const Wrapper = isLinks ? "nav" : "div";
  return (
    <Wrapper
      role={isLinks ? undefined : "tablist"}
      aria-label={rest["aria-label"]}
      className={cn(
        "no-scrollbar flex gap-1 overflow-x-auto",
        variant === "underline" && "gap-4 border-b border-line",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        const cls = cn(
          "flex shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap transition-colors",
          variant === "pill" && "h-9 rounded-full px-4",
          variant === "pill" &&
            (active ? "bg-primary text-white" : "bg-white text-muted hover:text-ink"),
          variant === "underline" && "-mb-px h-10 border-b-2 px-1",
          variant === "underline" &&
            (active
              ? "border-accent text-primary"
              : "border-transparent text-muted hover:text-ink"),
        );
        const badge = item.count !== undefined && (
          <span
            className={cn(
              "rounded-full px-1.5 text-xs tabular-nums",
              active && variant === "pill" ? "bg-white/20" : "bg-accent-100 text-accent-800",
            )}
          >
            {item.count}
          </span>
        );
        return item.href ? (
          <Link
            key={item.value}
            href={item.href}
            className={cls}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
            {badge}
          </Link>
        ) : (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={cls}
            onClick={() => onValueChange?.(item.value)}
          >
            {item.label}
            {badge}
          </button>
        );
      })}
    </Wrapper>
  );
}

/** Rounded filter-style tabs, e.g. payment sub-tabs. */
export function PillTabs(props: TabsProps) {
  return <Tabs {...props} variant="pill" />;
}

/** Underlined section tabs, e.g. student profile and candidate page tabs. */
export function UnderlineTabs(props: TabsProps) {
  return <Tabs {...props} variant="underline" />;
}
