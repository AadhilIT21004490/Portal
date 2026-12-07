import Link from "next/link";
import { AlertTriangle, ArrowRight, Layers, Users } from "lucide-react";
import { cn } from "@/lib/cn";
import { COURSE_TONES, type CourseTone } from "./tones";

/** Dashboard tile, one per course (FR-2.1). */
export function CourseTile({
  href,
  name,
  code,
  tone,
  grouping,
  groupCount,
  studentCount,
  overdueCount,
  runningGroup,
}: {
  href: string;
  name: string;
  code: string;
  tone: CourseTone;
  grouping: "batch" | "session";
  groupCount: number;
  studentCount: number;
  overdueCount: number;
  runningGroup?: string;
}) {
  const t = COURSE_TONES[tone];
  const groupWord = grouping === "batch" ? "batch" : "session";
  return (
    <Link
      href={href}
      className={cn(
        "group flex min-h-44 flex-col rounded-2xl p-5 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md",
        t.bg,
        t.text,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={cn("text-xs font-medium tracking-wide uppercase", t.sub)}>{code}</p>
          <h3 className="mt-1 text-lg leading-snug font-semibold">{name}</h3>
        </div>
        <ArrowRight
          className="size-5 shrink-0 opacity-70 transition-transform group-hover:translate-x-1"
          aria-hidden
        />
      </div>
      <dl className="mt-auto grid grid-cols-3 gap-2 pt-5 text-sm">
        <div>
          <dt className={cn("flex items-center gap-1 text-xs", t.sub)}>
            <Layers className="size-3.5 shrink-0" aria-hidden />{" "}
            {groupWord === "batch" ? "Batches" : "Sessions"}
          </dt>
          <dd className="font-semibold tabular-nums">{groupCount}</dd>
        </div>
        <div>
          <dt className={cn("flex items-center gap-1 text-xs", t.sub)}>
            <Users className="size-3.5 shrink-0" aria-hidden /> Students
          </dt>
          <dd className="font-semibold tabular-nums">{studentCount}</dd>
        </div>
        <div>
          <dt className={cn("flex items-center gap-1 text-xs", t.sub)}>
            <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> Overdue
          </dt>
          <dd className="font-semibold tabular-nums">{overdueCount}</dd>
        </div>
      </dl>
      <p className={cn("mt-3 text-xs", t.sub)}>
        {runningGroup ? `Running: ${runningGroup}` : `No ${groupWord} running`}
      </p>
    </Link>
  );
}
