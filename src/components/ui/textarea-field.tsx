import * as React from "react";
import { cn } from "@/lib/cn";
import { Label } from "./label";

/** Labelled textarea with an error line (NFR-4.3). */
export function TextareaField({
  label,
  name,
  error,
  hint,
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  name: string;
  error?: string;
  hint?: string;
}) {
  const id = props.id ?? `f-${name}`;
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <textarea
        id={id}
        name={name}
        rows={4}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy}
        className={cn(
          "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:border-primary-400 disabled:opacity-50 aria-invalid:border-danger",
          className,
        )}
        {...props}
      />
      {error ? (
        <p id={`${id}-err`} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
