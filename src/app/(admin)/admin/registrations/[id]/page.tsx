import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { z } from "zod";
import { FileChip, StatusTag, WhatsAppLink } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { PLAN_LABELS } from "@/lib/courses";
import { formatDateTime, formatDay, parseDateInput } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { DECLARATIONS, ID_TYPES, TIME_ZONES, WORK_STATUSES } from "@/lib/registration";
import { requireAdmin } from "@/server/auth/guards";
import { currentRates } from "@/server/services/exchange-rates";
import { getRegistration } from "@/server/services/registrations";
import { DecisionPanel } from "./decision-panel";

export const metadata = { title: "Registration" };

const FILE_LABELS: Record<string, string> = {
  registration_receipt: "Payment receipts",
  registration_cv: "CV",
  registration_case_study: "Case study reports",
};

/** One registration with every answer and file, and the approve / reject decision (FR-12.1, FR-12.2). */
export default async function RegistrationPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const reg = await getRegistration(id);
  if (!reg) notFound();
  const a = reg.answers;
  const isMock = reg.course.type === "mock_interview";
  const prices = (reg.course.mockPrices ?? {}) as Record<string, string>;
  const fee = isMock
    ? (prices[String(a.mockPackage ?? 1)] ?? reg.course.defaultFee.toString())
    : (reg.batch.fee ?? reg.course.defaultFee).toString();
  const rates = Object.fromEntries(
    (await currentRates()).map((r) => [r.currency, r.rate]),
  ) as Record<string, string | null>;
  const yes = (v: unknown) => (v ? "Yes" : "No");
  const paidOn = parseDateInput(a.paymentDate);

  const groups: [string, [string, React.ReactNode][]][] = [
    [
      "Course & details",
      [
        ["Course", `${reg.course.name} · ${reg.batch.code}`],
        ["Full name", a.fullName],
        ["Email", reg.email],
        ["WhatsApp", <WhatsAppLink key="w" phone={a.whatsapp} />],
        ["Country", a.country],
        ["City", a.city],
      ],
    ],
    [
      "Identity",
      [
        ["ID type", ID_TYPES.find((t) => t.value === a.idType)?.label ?? a.idType],
        ["ID number", a.idNumber],
      ],
    ],
    [
      "Work, study & course",
      [
        ["Working or studying", WORK_STATUSES.find((w) => w.value === a.workStatus)?.label ?? ""],
        ["Job title", a.jobTitle ?? "—"],
        ["Company", a.company ?? "—"],
        ["Highest qualification", a.highestQualification],
        ["Heard about ACL from", a.heardFrom],
        ...(isMock
          ? ([
              ["Target role or pathway", a.targetRole ?? "—"],
              ["Years of experience", String(a.experienceYears ?? "—")],
              [
                "Time zone",
                TIME_ZONES.find((t) => t.value === a.timezone)?.label ?? a.timezone ?? "—",
              ],
            ] as [string, React.ReactNode][])
          : []),
      ],
    ],
    [
      "Payment",
      [
        isMock
          ? ["Mock package", `${a.mockPackage} mock${(a.mockPackage ?? 1) > 1 ? "s" : ""}`]
          : ["Payment plan", PLAN_LABELS[a.plan] ?? String(a.plan)],
        ["Amount paid", formatMoney(a.amountPaid, a.currency)],
        ["Payment date", paidOn ? formatDay(paidOn) : a.paymentDate],
        ["Method", a.paymentMethod],
        ["Bank", a.bankName],
        ["Receipt / reference", a.receiptNo ?? "—"],
      ],
    ],
    [
      "Declarations",
      [
        ...(Object.keys(DECLARATIONS) as (keyof typeof DECLARATIONS)[]).map(
          (k) => [DECLARATIONS[k], yes(a[k])] as [string, React.ReactNode],
        ),
        ["Join the WhatsApp group", yes(a.whatsappOptIn)],
        ["Newsletter", yes(a.newsletterOptIn)],
      ],
    ],
  ];

  const fileGroups = Object.entries(FILE_LABELS)
    .map(([type, label]) => ({ label, files: reg.files.filter((f) => f.ownerType === type) }))
    .filter((g) => g.files.length);

  return (
    <>
      <Link
        href="/admin/registrations"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden /> Registrations
      </Link>
      <PageHeader
        title={reg.fullName}
        description={`Received ${formatDateTime(reg.createdAt)}`}
        actions={
          <StatusTag>
            {reg.status === "new" ? "New" : reg.status === "approved" ? "Approved" : "Rejected"}
          </StatusTag>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-5">
          {groups.map(([title, rows]) => (
            <Card key={title}>
              <CardTitle>{title}</CardTitle>
              <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm tab:grid-cols-[13rem_1fr] tab:gap-y-2">
                {rows.map(([k, v]) => (
                  <div key={k} className="grid gap-0.5 tab:contents">
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-medium break-words">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          ))}
          <Card>
            <CardTitle>Files</CardTitle>
            {fileGroups.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No files.</p>
            ) : (
              fileGroups.map((g) => (
                <div key={g.label} className="mt-3">
                  <p className="mb-1.5 text-sm text-muted">{g.label}</p>
                  <ul className="flex flex-wrap gap-2">
                    {g.files.map((f) => (
                      <li key={f.id}>
                        <FileChip
                          name={f.name}
                          size={f.size ?? undefined}
                          href={`/api/files/${f.id}`}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </Card>
        </div>

        <div className="grid content-start gap-5">
          {reg.status === "new" ? (
            <DecisionPanel
              id={reg.id}
              isMock={isMock}
              currency={reg.course.currency}
              plansAllowed={reg.course.plansAllowed}
              mockPrices={prices}
              rates={rates}
              defaults={{
                plan: String(a.plan),
                mockPackage: String(a.mockPackage ?? ""),
                fee,
                amount: a.amountPaid,
                currency: a.currency,
                paidOn: a.paymentDate,
                method: a.paymentMethod,
                bankName: a.bankName,
                receiptNo: a.receiptNo ?? "",
              }}
            />
          ) : (
            <Card>
              <CardTitle>{reg.status === "approved" ? "Approved" : "Rejected"}</CardTitle>
              <p className="mt-2 text-sm text-muted">
                By {reg.decidedBy?.name ?? "an admin"}
                {reg.decidedAt ? ` on ${formatDateTime(reg.decidedAt)}` : ""}.
              </p>
              {reg.rejectReason && <p className="mt-2 text-sm">Reason: {reg.rejectReason}</p>}
              {reg.student && (
                <Link
                  href={`/admin/students/${reg.student.id}`}
                  className="mt-3 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                >
                  Open the student <ExternalLink className="size-3.5" aria-hidden />
                </Link>
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
