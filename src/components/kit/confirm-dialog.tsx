"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * Ask before an action such as archive, deactivate or reject (NFR-5.3).
 * Throw from `onConfirm` to keep it open and show the message.
 */
export function ConfirmDialog({
  trigger,
  open: openProp,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "primary",
  confirmDisabled = false,
  children,
  onConfirm,
}: {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: "primary" | "danger";
  /** Keeps the confirm button off, e.g. until a typed confirmation matches. */
  confirmDisabled?: boolean;
  /** Extra content between the description and the buttons. */
  children?: React.ReactNode;
  onConfirm: () => Promise<void> | void;
}) {
  const [ownOpen, setOwnOpen] = React.useState(false);
  const open = openProp ?? ownOpen;
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function setOpen(o: boolean) {
    if (openProp === undefined) setOwnOpen(o);
    onOpenChange?.(o);
    if (!o) setError(null);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-md">
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription className="mt-2">{description}</DialogDescription>}
        {children}
        {error && (
          <p className="mt-4 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={tone}
            disabled={pending || confirmDisabled}
            onClick={async () => {
              setPending(true);
              setError(null);
              try {
                await onConfirm();
                setOpen(false);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Something went wrong");
              } finally {
                setPending(false);
              }
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
