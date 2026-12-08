import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { BATCH_STATUS_LABELS, PLAN_LABELS } from "@/lib/courses";
import { formatClockTime, formatDay, toDateInputValue } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { CopyButton } from "@/components/kit";
import { requireAdmin } from "@/server/auth/guards";
import { env } from "@/server/env";
import { registrationPath } from "@/server/services/registrations";
import { syllabusCount } from "@/server/services/syllabus";
import { loadBatch } from "../../../load";
import type { BatchCourseInfo, BatchValues } from "../../../form-values";
import { BatchSettingsActions } from "./settings-actions";

export const metadata = { title: "Settings" };

/** Batch or session settings (FR-3.3): details, edit, close and archive. */
export default async function BatchSettingsPage({
  params,
}: {
  params: Promise<{ courseId: string; batchId: string }>;
}) {
  await requireAdmin();
  const { courseId, batchId } = await params;
  const batch = await loadBatch(courseId, batchId);
  const { course } = batch;
  const isBatch = course.grouping === "batch";
  const Word = isBatch ? "Batch" : "Session";

  const info: BatchCourseInfo = {
    id: course.id,
    grouping: course.grouping,
    currency: course.currency,
    defaultFee: course.defaultFee.toString(),
    defaultPlan: course.defaultPlan,
    plansAllowed: course.plansAllowed,
    syllabusCount: isBatch ? await syllabusCount(course.id) : 0,
  };
  const values: BatchValues = {
    code: batch.code,
    status: batch.status,
    startDate: toDateInputValue(batch.startDate),
    endDate: toDateInputValue(batch.endDate),
    totalClasses: batch.totalClasses ? String(batch.totalClasses) : "",
    classDays: batch.classDays,
    classStartTime: batch.classStartTime ?? "",
    classEndTime: batch.classEndTime ?? "",
    fee: batch.fee?.toString() ?? "",
    defaultPlan: String(batch.defaultPlan ?? course.defaultPlan),
    whatsappGroupUrl: batch.whatsappGroupUrl ?? "",
    firstDueDate: toDateInputValue(batch.firstDueDate),
    secondDueDate: toDateInputValue(batch.secondDueDate),
    finalDueDate: toDateInputValue(batch.finalDueDate),
  };
  const due = (d: Date | null) => (d ? formatDay(d) : "Not set");

  const time = [batch.classStartTime, batch.classEndTime]
    .filter((t): t is string => !!t)
    .map(formatClockTime)
    .join(" – ");
  const regUrl = `${env().APP_URL}${registrationPath(course, batch.code)}`;
  const rows: [string, React.ReactNode][] = [
    ["Code", batch.code],
    ["Status", BATCH_STATUS_LABELS[batch.status]],
    ["Start date", batch.startDate ? formatDay(batch.startDate) : "Not set"],
    ["End date", batch.endDate ? formatDay(batch.endDate) : "Not set"],
    ...(isBatch
      ? ([
          ["Class days", batch.classDays.join(", ") || "Not set"],
          ["Class time (Sri Lanka)", time || "Not set"],
          ["Total classes", batch.totalClasses ?? "Not set"],
          ["Course fee", batch.fee ? formatMoney(batch.fee, course.currency) : "Not set"],
          ["Default payment plan", PLAN_LABELS[batch.defaultPlan ?? course.defaultPlan]],
        ] as [string, React.ReactNode][])
      : []),
    ...(isBatch
      ? ([
          ["1st payment due", due(batch.firstDueDate)],
          ["2nd payment due (3-payment plan)", due(batch.secondDueDate)],
          ["Final payment due", due(batch.finalDueDate)],
        ] as [string, React.ReactNode][])
      : ([["Payment due", due(batch.firstDueDate)]] as [string, React.ReactNode][])),
    [
      "Registration link",
      batch.status === "completed" ? (
        "Closed (the " + Word.toLowerCase() + " is completed)"
      ) : (
        <span key="reg" className="flex flex-wrap items-center gap-2">
          <a
            href={regUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-primary hover:underline"
          >
            {regUrl}
          </a>
          <CopyButton text={regUrl} />
        </span>
      ),
    ],
    [
      "WhatsApp group",
      batch.whatsappGroupUrl ? (
        <a
          href={batch.whatsappGroupUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
        >
          Open group <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : (
        "Not set"
      ),
    ],
  ];

  return (
    <>
      <PageHeader
        title={`${Word} settings`}
        description="Changes are recorded in the audit log."
        actions={
          <BatchSettingsActions
            course={info}
            values={values}
            batchId={batch.id}
            word={course.grouping}
            completed={batch.status === "completed"}
          />
        }
      />
      <Card>
        <dl className="grid gap-x-6 gap-y-4 text-sm tab:grid-cols-[14rem_1fr] tab:gap-y-3">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-0.5 tab:contents">
              <dt className="text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </>
  );
}
