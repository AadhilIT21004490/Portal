"use client";

import * as React from "react";
import { Check, Copy, Video } from "lucide-react";
import { Button } from "@/components/ui/button";

function providerOf(url: string): string {
  if (/teams\.(microsoft|live)\.com/i.test(url)) return "Microsoft Teams";
  if (/zoom\.us/i.test(url)) return "Zoom";
  return "online meeting";
}

/** Meeting link for a class or mock (FR-5.5, FR-10.3) with Join and Copy. */
export function TeamsLinkBox({ url }: { url?: string | null }) {
  const [copied, setCopied] = React.useState(false);
  if (!url) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-white px-4 py-3 text-sm text-muted">
        Meeting link not added yet
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary-100 bg-primary-50 px-4 py-3">
      <Video className="size-5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 text-sm font-medium">Join on {providerOf(url)}</span>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
        </Button>
        <Button asChild size="sm">
          <a href={url} target="_blank" rel="noopener noreferrer">
            Join
          </a>
        </Button>
      </div>
    </div>
  );
}
