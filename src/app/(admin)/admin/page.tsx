import Link from "next/link";
import { BellRing, CalendarClock, LayoutGrid, Plus } from "lucide-react";
import { CourseTile } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdmin } from "@/server/auth/guards";
import { dashboardTiles } from "@/server/services/courses";
import { registrationCounts } from "@/server/services/registrations";

export const metadata = { title: "Dashboard" };

function Empty({ icon: Icon, text }: { icon: typeof LayoutGrid; text: string }) {
  return (
    <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
      <Icon className="size-6 text-primary-300" aria-hidden />
      {text}
    </div>
  );
}

/** Dashboard (FR-2.x): course tiles from Phase 2; payments, finance and alerts in phases 4, 7 and 8. */
export default async function AdminDashboard() {
  await requireAdmin();
  const [tiles, regCounts] = await Promise.all([dashboardTiles(), registrationCounts()]);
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
          <CardTitle>Payments overview</CardTitle>
          <Empty icon={LayoutGrid} text="Total fee, paid and outstanding in LKR (Phase 4)." />
        </Card>
        <Card>
          <CardTitle>Finance</CardTitle>
          <Empty
            icon={LayoutGrid}
            text="Income, expenses, profit and tax for the year (Phase 8)."
          />
        </Card>
        <Card>
          <CardTitle>Alerts</CardTitle>
          {regCounts.new > 0 ? (
            <ul className="mt-3 grid gap-2 text-sm">
              <li>
                <Link
                  href="/admin/registrations"
                  className="flex items-center justify-between gap-3 rounded-xl bg-primary-50 px-4 py-3 font-medium text-primary-800 hover:bg-primary-100"
                >
                  <span className="inline-flex items-center gap-2">
                    <BellRing className="size-4" aria-hidden />
                    {regCounts.new} new registration{regCounts.new === 1 ? "" : "s"} to review
                  </span>
                  <span aria-hidden>→</span>
                </Link>
              </li>
            </ul>
          ) : (
            <Empty
              icon={BellRing}
              text="Nothing needs you now. New registrations show here; uploads and overdue instalments follow in later phases."
            />
          )}
        </Card>
        <Card>
          <CardTitle>Coming up</CardTitle>
          <Empty icon={CalendarClock} text="Classes and mock interviews in the next 14 days." />
        </Card>
      </div>
    </>
  );
}
