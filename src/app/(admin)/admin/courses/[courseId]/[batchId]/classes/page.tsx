import { notFound } from "next/navigation";
import { KpiCard } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { colomboInputs } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import { classSlots, groupByMonth } from "@/server/class-schedule";
import { listClasses } from "@/server/services/classes";
import { listSyllabus } from "@/server/services/syllabus";
import { classStatus } from "@/server/status";
import { loadBatch } from "../../../load";
import { ClassCalendar, FillFromSyllabusButton, type SlotView } from "./classes-client";

export const metadata = { title: "Classes & slides" };

/** Class calendar by month with materials per class (FR-5.1 to FR-5.6). */
export default async function ClassesPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  if (batch.course.grouping !== "batch") notFound();
  const [classes, syllabus] = await Promise.all([
    listClasses(batch.id),
    listSyllabus(batch.course.id),
  ]);
  const now = new Date();
  const views = classes.map((c) => ({ ...c, state: classStatus(c.startsAt, now) }));
  const groups = groupByMonth(classSlots(views, batch.totalClasses)).map((g) => ({
    month: g.month,
    slots: g.slots.map((s): SlotView => ({
      number: s.number,
      state: s.cls ? s.cls.state : "empty",
      cls: s.cls && {
        id: s.cls.id,
        topic: s.cls.topic,
        startsAt: s.cls.startsAt?.toISOString() ?? null,
        start: colomboInputs(s.cls.startsAt),
        endTime: colomboInputs(s.cls.endsAt).time,
        meetingLink: s.cls.meetingLink,
        lecturer: s.cls.lecturer,
        notes: s.cls.notes,
        links: s.cls.links,
        rescheduled: !!s.cls.rescheduledAt,
        files: s.cls.files.map((f) => ({ id: f.id, name: f.name, size: f.size })),
        syllabusFiles: s.cls.syllabusFiles.map((f) => ({ id: f.id, name: f.name, size: f.size })),
      },
    })),
  }));
  const have = new Set(classes.map((c) => c.number));
  const missingFromSyllabus = syllabus.filter((s) => !have.has(s.number)).length;
  const done = views.filter((c) => c.state === "done").length;
  const withFiles = views.filter((c) => c.files.length + c.syllabusFiles.length > 0).length;
  const total = Math.max(batch.totalClasses ?? 0, ...classes.map((c) => c.number), 0);

  return (
    <>
      <PageHeader
        title="Classes & slides"
        description="Upload up to 10 files per class; the batch sees them once uploaded. Dropping files on an empty slot creates that class."
        actions={
          missingFromSyllabus > 0 ? (
            <FillFromSyllabusButton batchId={batch.id} count={missingFromSyllabus} />
          ) : undefined
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 tab:grid-cols-3">
        <KpiCard label="Classes" value={total} />
        <KpiCard label="Completed" value={`${done} of ${total}`} />
        <KpiCard label="With materials" value={withFiles} className="col-span-2 tab:col-span-1" />
      </div>
      <ClassCalendar
        batchId={batch.id}
        groups={groups}
        defaultTimes={{ start: batch.classStartTime ?? "", end: batch.classEndTime ?? "" }}
      />
    </>
  );
}
