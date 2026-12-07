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
 * Dialog that wraps a form. `onSubmit` receives the FormData; throw an Error to
 * keep the dialog open and show its message. Give `trigger` for a button that
 * opens it, or control it with `open` and `onOpenChange` (e.g. from a menu).
 */
export function FormDialog({
  trigger,
  open: openProp,
  onOpenChange,
  title,
  description,
  submitLabel = "Save",
  onSubmit,
  children,
}: {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel?: string;
  onSubmit: (data: FormData) => Promise<void> | void;
  children: React.ReactNode;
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

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onSubmit(new FormData(e.currentTarget));
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription className="mt-1">{description}</DialogDescription>}
        <form onSubmit={handleSubmit} className="mt-5 grid gap-4">
          {children}
          {error && (
            <p className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
