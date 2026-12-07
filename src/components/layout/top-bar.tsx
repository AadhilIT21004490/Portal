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
