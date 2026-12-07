import { BellRing, CalendarClock, LayoutGrid, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";

export const metadata = { title: "Dashboard" };

function Empty({ icon: Icon, text }: { icon: typeof LayoutGrid; text: string }) {
  return (
    <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
      <Icon className="size-6 text-primary-300" aria-hidden />
      {text}
    </div>
  );
}

/** Dashboard shell (FR-2.x). Filled in by phases 2, 4, 7 and 8. */
export default function AdminDashboard() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Courses, payments, finance and alerts at a glance."
        actions={
          <Button disabled title="Phase 2">
            <Plus /> Add course
          </Button>
        }
      />
      <section aria-labelledby="courses-h">
        <h2 id="courses-h" className="sr-only">
          Courses
        </h2>
        <Empty
          icon={LayoutGrid}
          text="Course tiles appear here once courses are added (Phase 2)."
        />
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
          <Empty
            icon={BellRing}
            text="New uploads, registrations, overdue instalments and reports."
          />
        </Card>
        <Card>
          <CardTitle>Coming up</CardTitle>
          <Empty icon={CalendarClock} text="Classes and mock interviews in the next 14 days." />
        </Card>
      </div>
    </>
  );
}
