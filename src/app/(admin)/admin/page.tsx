import Link from "next/link";
import { ArrowRight, BellRing, CalendarClock, LayoutGrid, Plus } from "lucide-react";
import { CourseTile, FinanceBox } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/server/auth/guards";
import { dashboardTiles } from "@/server/services/courses";
import { paymentsOverviewLkr, pendingPaymentCount } from "@/server/services/payments";
import { registrationCounts } from "@/server/services/registrations";
import { formatAmount } from "@/lib/money";
import { formatDate, formatTime } from "@/lib/dates";
import { submissionsToMark } from "@/server/services/assessments";
import { comingUp } from "@/server/services/dashboard";
import { financeSummary } from "@/server/services/finance";
import { mockReportAlerts } from "@/server/services/mocks";

export const metadata = { title: "Dashboard" };

function Empty({ icon: Icon, text }: { icon: typeof LayoutGrid; text: string }) {
  return (
    <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
      <Icon className="size-6 text-primary-300" aria-hidden />
      {text}
    </div>
  );
}

/** Dashboard (FR-2.x): course tiles, payments, finance (FR-2.3), alerts (FR-2.4) and coming up (FR-2.6). */
export default async function AdminDashboard() {
  await requireAdmin();
  const [tiles, regCounts, pay, pending, reports, toMark, upcoming, fin] = await Promise.all([
    dashboardTiles(),
    registrationCounts(),
    paymentsOverviewLkr(),
    pendingPaymentCount(),
    mockReportAlerts(),
    submissionsToMark(),
    comingUp(),
    financeSummary(),
  ]);
  const overdue = tiles.reduce((n, t) => n + t.overdueCount, 0);
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const alerts = [
    regCounts.new && {
      href: "/admin/registrations",
      text: `${plural(regCounts.new, "new registration")} to review`,
      tone: "bg-primary-50 text-primary-800 hover:bg-primary-100",
    },
    pending && {
      href: "/admin/payments?status=pending",
      text: `${plural(pending, "payment upload")} awaiting check`,
      tone: "bg-accent-100 text-accent-800 hover:bg-accent-200",
    },
    overdue && {
      href: "/admin/payments",
      text: `${plural(overdue, "student")} with an overdue instalment`,
      tone: "bg-danger-50 text-danger hover:bg-danger-50/70",
    },
    // FR-2.4: mock reports overdue or pending, and assessment work to mark.
    ...reports.flatMap((r) => {
      const href = `/admin/courses/${r.courseId}/${r.batchId}/reports`;
      return [
        r.overdue && {
          href: `${href}#overdue`,
          text: `${plural(r.overdue, "mock report")} overdue · ${r.code}`,
          tone: "bg-danger-50 text-danger hover:bg-danger-50/70",
        },
        r.pending && {
          href,
          text: `${plural(r.pending, "mock report")} pending · ${r.code}`,
          tone: "bg-warning-50 text-warning hover:bg-warning-50/70",
        },
      ];
    }),
    ...toMark.map((m) => ({
      href: `/admin/courses/${m.courseId}/${m.batchId}/assessments`,
      text: `${plural(m.count, "assessment submission")} to mark · ${m.code}`,
      tone: "bg-primary-50 text-primary-800 hover:bg-primary-100",
    })),
  ].filter((x): x is { href: string; text: string; tone: string } => !!x);
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Courses, payments, finance and alerts at a glance."
        actions={
          <Button asChild>
            <Link href="/admin/courses/new">
              <Plus /> Add course
            </Link>
          </Button>
        }
      />
      <section aria-labelledby="courses-h">
        <h2 id="courses-h" className="sr-only">
          Courses
        </h2>
        {tiles.length === 0 ? (
          <Empty icon={LayoutGrid} text="No courses yet. Add the first course to start." />
        ) : (
          <div className="grid gap-4 tab:grid-cols-2 xl:grid-cols-4">
            {tiles.map((t) => (
              <CourseTile
                key={t.id}
                href={`/admin/courses/${t.id}`}
                name={t.name}
                code={t.code}
                tone={t.tone}
                grouping={t.grouping}
                groupCount={t.groupCount}
                studentCount={t.studentCount}
                overdueCount={t.overdueCount}
                runningGroup={t.runningGroups.join(", ") || undefined}
              />
            ))}
          </div>
        )}
      </section>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Payments overview</CardTitle>
            <Link
              href="/admin/payments"
              className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              All payments <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
            {(
              [
                ["Total fee", pay.fee, ""],
                ["Paid", pay.paid, "text-success"],
                ["Outstanding", pay.outstanding, "text-danger"],
              ] as const
            ).map(([k, v, tone]) => (
              <div key={k} className="rounded-xl bg-page px-3 py-2">
                <dt className="text-xs text-muted">{k} (LKR)</dt>
                <dd className={`font-semibold tabular-nums ${tone}`}>{formatAmount(v)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">
            Active students, all courses. Paid uses each payment&rsquo;s locked rate, less refunds.
            {pay.estimated && " Fees and outstanding in other currencies use today's rate."}
            {pay.missingRates.length > 0 &&
              ` No rate in Settings for ${pay.missingRates.join(", ")}: those courses are left out.`}
          </p>
        </Card>
        <FinanceBox
          year={fin.year}
          income={fin.income}
          expenses={fin.expenses}
          profitBeforeTax={fin.profit}
          tax={fin.tax}
          profitAfterTax={fin.afterTax}
        />
        <Card>
          <CardTitle>Alerts</CardTitle>
          {alerts.length ? (
            <ul className="mt-3 grid gap-2 text-sm">
              {alerts.map((al) => (
                <li key={al.href + al.text}>
                  <Link
                    href={al.href}
                    className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 font-medium ${al.tone}`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <BellRing className="size-4" aria-hidden />
                      {al.text}
                    </span>
                    <span aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={BellRing} text="Nothing needs you now." />
          )}
        </Card>
        <Card>
          <CardTitle>Coming up</CardTitle>
          {upcoming.length ? (
            <ul className="mt-3 grid gap-1 text-sm" aria-label="Coming up in the next 14 days">
              {upcoming.map((u) => (
                <li key={u.id}>
                  <Link
                    href={u.href}
                    className="grid grid-cols-[5.5rem_1fr] gap-3 rounded-xl px-3 py-2 hover:bg-page"
                  >
                    <span className="text-xs text-muted">
                      <span className="block font-medium text-ink">{formatDate(u.startsAt)}</span>
                      {formatTime(u.startsAt)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{u.title}</span>
                      <span className="text-xs text-muted">
                        {u.kind === "mock" ? "Mock interview" : "Class"} · {u.detail}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={CalendarClock} text="No classes or mock interviews in the next 14 days." />
          )}
        </Card>
      </div>
    </>
  );
}
