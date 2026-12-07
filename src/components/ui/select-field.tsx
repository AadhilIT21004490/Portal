import * as React from "react";
import { cn } from "@/lib/cn";
import { Label } from "./label";

/** Labelled native select with an error line (NFR-4.3). Native so it works well on phones. */
export function SelectField({
  label,
  name,
  error,
  hint,
  options,
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  options: { value: string; label: string }[];
}) {
  const id = props.id ?? `f-${name}`;
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        name={name}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy}
        className={cn(
          "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink focus-visible:border-primary-400 disabled:opacity-50 aria-invalid:border-danger",
          className,
        )}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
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
