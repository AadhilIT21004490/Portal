import * as React from "react";
import { Logo } from "./logo";

export function TopBar({ home, children }: { home: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
        <Logo href={home} />
        <div className="flex items-center gap-1">{children}</div>
      </div>
    </header>
  );
}

/** Placeholder until Auth.js sessions land in Phase 1. */
export function UserChip({ name, role }: { name: string; role: string }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex items-center gap-2 rounded-full py-1 pr-1 pl-3">
      <span className="hidden text-right leading-tight tab:block">
        <span className="block text-sm font-medium">{name}</span>
        <span className="block text-xs text-muted">{role}</span>
      </span>
      <span className="flex size-9 items-center justify-center rounded-full bg-accent-100 text-sm font-semibold text-accent-800">
        {initials}
      </span>
    </div>
  );
}
