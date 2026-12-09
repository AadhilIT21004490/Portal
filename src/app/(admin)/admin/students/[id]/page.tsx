import Link from "next/link";
import { notFound } from "next/navigation";
import { Eye } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { StackTable, StatusTag, WhatsAppLink } from "@/components/kit";
import { Card } from "@/components/ui/card";
import { groupWord, PLAN_LABELS } from "@/lib/courses";
import { formatDateTime, formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import { ID_TYPES, TIME_ZONES, WORK_STATUSES } from "@/lib/registration";
import { requireAdmin } from "@/server/auth/guards";
import { listBatches } from "@/server/services/batches";
import { studentProfile } from "@/server/services/students";
import { studentValues } from "../student-values";
import {
  DueDatesDialog,
  FeePlanDialog,
  PaymentActions,
  RecordPaymentDialog,
  RefundDialog,
} from "../../payments/payment-dialogs";
import { PAYMENT_STATUS_LABEL } from "../../payments/payments-table";
import { enrolmentRef, paymentRef, ratesMap, todayInput } from "../../payments/refs";
import { PrivacyCard } from "./privacy-card";
import { MoveEnrolment, ProfileActions } from "./profile-actions";
import { ScoreProgress, statusTone } from "@/components/kit";
import { MOCK_STATUS_LABEL } from "@/lib/mocks";
import { enrolmentAssessments } from "@/server/services/assessments";
import { CANDIDATE_MATERIAL, filesByOwner, mocksOfEnrolments } from "@/server/services/mocks";
import { CandidateMaterials } from "../../courses/mock-client";

export const metadata = { title: "Student" };

const UUID = /^[0-9a-f-]{36}$/i;

function Details({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm tab:grid-cols-[12rem_1fr]">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-0.5 tab:contents">
          <dt className="text-muted">{k}</dt>
          <dd className="font-medium break-words">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** FR-4.3: one student's details, enrolments, instalments and payments. FR-4.7: several enrolments. */
export default async function StudentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const s = await studentProfile(id);
  if (!s) notFound();

  const [rates, today] = [await ratesMap(), todayInput()];
  const courseIds = [...new Set(s.enrolments.map((e) => e.batch.courseId))];
  const batchesByCourse = new Map(
    await Promise.all(courseIds.map(async (c) => [c, await listBatches(c)] as const)),
  );
  const mock = s.enrolments.some((e) => e.batch.course.type === "mock_interview");
  const idType = ID_TYPES.find((t) => t.value === s.idType)?.label;
  // FR-4.3: course-specific sections: mock interviews, or module assessments.
  const mockIds = s.enrolments
    .filter((e) => e.batch.course.type === "mock_interview")
    .map((e) => e.id);
  const [mocksBy, materialsBy] = await Promise.all([
    mocksOfEnrolments(mockIds),
    filesByOwner(CANDIDATE_MATERIAL, mockIds),
  ]);
  const assessmentsBy = new Map(
    await Promise.all(
      s.enrolments
        .filter((e) => e.batch.course.hasAssessments && e.batch.course.grouping === "batch")
        .map(
          async (e) =>
            [
              e.id,
              await enrolmentAssessments({ id: e.id, batchId: e.batchId, userId: s.userId }),
            ] as const,
        ),
    ),
  );

  return (
    <>
      <PageHeader
        title={s.fullName}
        description={s.user.active ? "Active student" : "Deactivated: cannot sign in"}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/admin/students/${s.id}/portal`}>
                <Eye /> View as student
              </Link>
            </Button>
            <ProfileActions
              studentId={s.id}
              values={studentValues(s)}
              mock={mock}
              active={s.user.active}
            />
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Details</h2>
          <Details
            rows={[
              [
                "Email",
                <a key="e" href={`mailto:${s.email}`} className="hover:underline">
                  {s.email}
                </a>,
              ],
              ["WhatsApp", <WhatsAppLink key="w" phone={s.whatsapp} />],
              ["Location", [s.city, s.country].filter(Boolean).join(", ")],
              ["Working / studying", WORK_STATUSES.find((w) => w.value === s.workStatus)?.label],
              ["Job title", s.jobTitle],
              ["Company", s.company],
              ["Highest qualification", s.highestQualification],
              ["Heard about ACL from", s.heardFrom],
              ["ID", idType ? `${idType}: ${s.idNumber ?? ""}` : s.idNumber],
              ...(mock
                ? ([
                    ["Target role", s.targetRole],
                    ["Experience", s.experienceYears == null ? null : `${s.experienceYears} years`],
                    [
                      "Time zone",
                      TIME_ZONES.find((t) => t.value === s.timezone)?.label ?? s.timezone,
                    ],
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
        </Card>
        <Card>
          <h2 className="mb-4 font-semibold">Account</h2>
          <Details
            rows={[
              ["Status", <StatusTag key="s">{s.user.active ? "Active" : "Inactive"}</StatusTag>],
              ["Password", s.user.passwordHash ? "Set" : "Not set yet (sign-in link sent)"],
              ["Last sign-in", s.user.lastLoginAt ? formatDateTime(s.user.lastLoginAt) : "Never"],
              ["Student since", formatDay(s.createdAt)],
              [
                "Registrations",
                s.registrations.length
                  ? s.registrations.map((r) => (
                      <Link
                        key={r.id}
                        href={`/admin/registrations/${r.id}`}
                        className="mr-2 text-primary hover:underline"
                      >
                        {formatDay(r.createdAt)}
                      </Link>
                    ))
                  : "Added by ACL",
              ],
            ]}
          />
        </Card>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Enrolments</h2>
      {s.enrolments.length === 0 && <p className="text-sm text-muted">No enrolments.</p>}
      <div className="grid gap-5">
        {s.enrolments.map((e) => {
          const { course } = e.batch;
          const word = groupWord(course.grouping);
          const m = e.money;
          const others = (batchesByCourse.get(course.id) ?? [])
            .filter((b) => b.id !== e.batchId)
            .map((b) => ({ value: b.id, label: b.code }));
          const ref = enrolmentRef(e, `${s.fullName} · ${course.code} ${e.batch.code}`);
          const boxes: [string, string, string?][] = [
            ["Fee", formatMoney(e.fee, e.currency)],
            [
              "Discount",
              m.discounted
                ? `${formatMoney(e.discountAmount, e.currency)}${e.discountNote ? ` (${e.discountNote})` : ""}`
                : "None",
            ],
            ["Paid", formatMoney(m.paid, e.currency)],
            [
              "Balance",
              formatMoney(m.balance, e.currency),
              toCents(m.balance) > 0n ? "text-danger" : "text-success",
            ],
          ];
          if (toCents(m.refunded) > 0n)
            boxes.push(["Refunded", formatMoney(m.refunded, e.currency)]);
          if (toCents(m.overpaid) > 0n)
            boxes.push(["Overpaid", formatMoney(m.overpaid, e.currency), "text-warning"]);
          return (
            <Card key={e.id}>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/admin/courses/${course.id}/${e.batchId}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {course.name} · {e.batch.code}
                  </Link>
                  <p className="text-sm text-muted">
                    {e.mockPackage
                      ? `${e.mockPackage} mock${e.mockPackage === 1 ? "" : "s"}`
                      : PLAN_LABELS[e.plan]}
                    {e.status === "withdrawn" && " · Withdrawn"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <RecordPaymentDialog enrolment={ref} rates={rates} today={today} />
                  <FeePlanDialog
                    enrolmentId={e.id}
                    values={{
                      fee: e.fee.toString(),
                      discountAmount: e.discountAmount.toFixed(2),
                      discountNote: e.discountNote ?? "",
                      plan: e.plan,
                      currency: e.currency,
                    }}
                    plansAllowed={course.plansAllowed}
                    mock={course.type === "mock_interview"}
                  />
                  <DueDatesDialog enrolment={ref} />
                  {toCents(m.paid) > 0n && (
                    <RefundDialog enrolment={ref} rates={rates} today={today} />
                  )}
                  <MoveEnrolment
                    enrolmentId={e.id}
                    current={e.batch.code}
                    options={others}
                    word={word}
                  />
                </div>
              </div>
              {m.pendingCount > 0 && (
                <p className="mb-3 rounded-xl bg-warning-50 px-4 py-2 text-sm text-warning">
                  {m.pendingCount} upload{m.pendingCount === 1 ? "" : "s"} awaiting check: not
                  counted as paid until confirmed.
                </p>
              )}
              <dl className="mb-4 grid grid-cols-2 gap-3 text-sm tab:grid-cols-4">
                {boxes.map(([k, v, tone]) => (
                  <div key={k} className="rounded-xl bg-page px-3 py-2">
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className={`font-semibold ${tone ?? ""}`}>{v}</dd>
                  </div>
                ))}
              </dl>
              {course.type === "mock_interview" && (
                <div className="mb-5 grid gap-3 rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Mock interviews</h3>
                    <Link
                      href={`/admin/courses/${course.id}/${e.batchId}/schedule`}
                      className="text-sm text-primary hover:underline"
                    >
                      Interview schedule
                    </Link>
                  </div>
                  <ul className="grid gap-2 text-sm tab:grid-cols-3">
                    {Array.from({ length: e.mockPackage ?? 0 }, (_, i) => {
                      const m = mocksBy.get(e.id)?.find((x) => x.number === i + 1);
                      return (
                        <li key={i} className="rounded-xl bg-page px-3 py-2">
                          <p className="font-medium">Mock {i + 1}</p>
                          {m ? (
                            <>
                              <p className="text-xs text-muted">
                                {m.startsAt ? formatDateTime(m.startsAt) : "Date not set"}
                              </p>
                              <p className="mt-1 flex flex-wrap gap-1">
                                <StatusTag>{MOCK_STATUS_LABEL[m.status]}</StatusTag>
                                {m.reportStatus && (
                                  <StatusTag tone={statusTone(m.reportStatus)}>
                                    {`Report ${m.reportStatus.toLowerCase()}`}
                                  </StatusTag>
                                )}
                              </p>
                            </>
                          ) : (
                            <p className="text-xs text-muted">Not booked</p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <ScoreProgress
                    caption={`Score progress of ${s.fullName}`}
                    mocks={(mocksBy.get(e.id) ?? []).flatMap((m) =>
                      m.score ? [{ number: m.number, score: m.score }] : [],
                    )}
                  />
                  <h4 className="text-xs font-medium text-muted">Study materials</h4>
                  <CandidateMaterials
                    enrolmentId={e.id}
                    name={s.fullName}
                    files={materialsBy.get(e.id) ?? []}
                  />
                </div>
              )}
              {assessmentsBy.has(e.id) && (
                <div className="mb-5 grid gap-3 rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Assessments</h3>
                    <Link
                      href={`/admin/courses/${course.id}/${e.batchId}/assessments`}
                      className="text-sm text-primary hover:underline"
                    >
                      Mark in the batch
                    </Link>
                  </div>
                  <ul className="grid gap-2 text-sm tab:grid-cols-3">
                    {assessmentsBy.get(e.id)!.map((a) => (
                      <li key={a.id} className="rounded-xl bg-page px-3 py-2">
                        <p className="font-medium">
                          Module {a.moduleNo}: {a.title}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-1">
                          <StatusTag>{a.status}</StatusTag>
                          {a.late && <StatusTag>Late</StatusTag>}
                          {a.current?.mark != null && (
                            <span className="text-xs font-semibold">
                              {a.current.mark} / {a.totalMarks}
                            </span>
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <h3 className="mb-2 text-sm font-semibold">Instalments</h3>
              <StackTable
                caption="Instalments"
                rows={m.instalments}
                rowKey={(i) => String(i.number)}
                columns={[
                  { key: "label", header: "Instalment", primary: true, cell: (i) => i.label },
                  {
                    key: "amount",
                    header: "Amount",
                    align: "right",
                    cell: (i) => formatMoney(i.amount, e.currency),
                  },
                  {
                    key: "paid",
                    header: "Paid",
                    align: "right",
                    cell: (i) => formatMoney(i.paid, e.currency),
                  },
                  {
                    key: "due",
                    header: "Due",
                    cell: (i) => (i.dueDate ? formatDay(i.dueDate) : "Not set"),
                  },
                  {
                    key: "status",
                    header: "Status",
                    cell: (i) => <StatusTag>{i.status}</StatusTag>,
                  },
                ]}
              />
              <h3 className="mt-5 mb-2 text-sm font-semibold">Payment history</h3>
              <StackTable
                caption="Payments"
                rows={e.payments}
                rowKey={(p) => p.id}
                emptyText="No payments recorded yet."
                columns={[
                  {
                    key: "date",
                    header: "Paid on",
                    primary: true,
                    cell: (p) => formatDay(p.paidOn),
                  },
                  {
                    key: "amount",
                    header: "Amount",
                    align: "right",
                    cell: (p) => (
                      <span className="inline-flex flex-col items-end">
                        <span>{formatMoney(p.amount, p.currency)}</span>
                        {p.currency !== "LKR" && (
                          <span className="text-xs text-muted">
                            @ {p.rateToLkr.toFixed(4)} = {formatMoney(p.amountLkr, "LKR")}
                          </span>
                        )}
                      </span>
                    ),
                  },
                  {
                    key: "applied",
                    header: `Counts as (${e.currency})`,
                    align: "right",
                    cell: (p) =>
                      p.status === "confirmed" ? formatMoney(p.appliedAmount, e.currency) : "—",
                  },
                  {
                    key: "method",
                    header: "Method",
                    hideOnCard: true,
                    cell: (p) =>
                      [p.method, p.bankName, p.receiptNo && `No. ${p.receiptNo}`]
                        .filter(Boolean)
                        .join(" · ") || "—",
                  },
                  {
                    key: "receipts",
                    header: "Receipts",
                    cell: (p) =>
                      p.receipts.length ? (
                        <span className="inline-flex flex-wrap gap-1">
                          {p.receipts.map((f) => (
                            <a
                              key={f.id}
                              href={`/api/files/${f.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline"
                            >
                              {f.name}
                            </a>
                          ))}
                        </span>
                      ) : (
                        "—"
                      ),
                  },
                  {
                    key: "status",
                    header: "Status",
                    cell: (p) => (
                      <span className="inline-flex flex-col items-end gap-0.5 tab:items-start">
                        <StatusTag>{PAYMENT_STATUS_LABEL[p.status]}</StatusTag>
                        {p.reviewNote && <span className="text-xs text-muted">{p.reviewNote}</span>}
                      </span>
                    ),
                  },
                  {
                    key: "actions",
                    header: "",
                    align: "right",
                    cell: (p) => (
                      <PaymentActions
                        payment={paymentRef(p, p.receipts.length)}
                        enrolment={ref}
                        rates={rates}
                      />
                    ),
                  },
                ]}
              />
              {e.refunds.length > 0 && (
                <>
                  <h3 className="mt-5 mb-2 text-sm font-semibold">Refunds</h3>
                  <StackTable
                    caption="Refunds"
                    rows={e.refunds}
                    rowKey={(r) => r.id}
                    columns={[
                      {
                        key: "date",
                        header: "Refunded on",
                        primary: true,
                        cell: (r) => formatDay(r.refundedOn),
                      },
                      {
                        key: "amount",
                        header: "Amount",
                        align: "right",
                        cell: (r) => formatMoney(r.amount, r.currency),
                      },
                      {
                        key: "applied",
                        header: `Deducted (${e.currency})`,
                        align: "right",
                        cell: (r) => formatMoney(r.appliedAmount, e.currency),
                      },
                      { key: "reason", header: "Reason", wrap: true, cell: (r) => r.reason },
                      { key: "by", header: "Recorded by", cell: (r) => r.recordedBy.name },
                    ]}
                  />
                </>
              )}
            </Card>
          );
        })}
      </div>

      <PrivacyCard studentId={s.id} name={s.fullName} />
    </>
  );
}
