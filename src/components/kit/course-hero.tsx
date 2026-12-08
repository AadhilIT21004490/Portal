import * as React from "react";
import { cn } from "@/lib/cn";
import { COURSE_TONES, type CourseTone } from "./tones";

/** Coloured course header with the KPI strip (FR-3.1). */
export function CourseHero({
  name,
  code,
  tone,
  kpis,
  actions,
}: {
  name: string;
  code: string;
  tone: CourseTone;
  kpis: { label: string; value: React.ReactNode }[];
  actions?: React.ReactNode;
}) {
  const t = COURSE_TONES[tone];
  return (
    <section className={cn("rounded-2xl p-5 tab:p-6", t.bg, t.text)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={cn("text-xs font-medium tracking-wide uppercase", t.sub)}>{code}</p>
          <h1 className="mt-1 text-2xl font-semibold">{name}</h1>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 tab:grid-cols-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
            <dt className={cn("text-xs", t.sub)}>{k.label}</dt>
            <dd className="mt-0.5 font-display text-base font-bold tabular-nums">{k.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
