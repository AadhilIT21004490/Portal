import { Construction } from "lucide-react";
import { PageHeader } from "./page-header";

/** Temporary page for a section that a later phase builds (docs/SPEC.md B6). */
export function PagePlaceholder({
  title,
  phase,
  requirements,
  description,
}: {
  title: string;
  phase: number;
  requirements: string;
  description?: string;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-primary-200 bg-white px-6 py-14 text-center">
        <Construction className="size-8 text-accent" aria-hidden />
        <p className="font-medium">Built in Phase {phase}</p>
        <p className="text-sm text-muted">{requirements}</p>
      </div>
    </>
  );
}
