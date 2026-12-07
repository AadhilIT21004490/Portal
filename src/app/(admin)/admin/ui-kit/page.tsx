import { Banknote, TrendingUp, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  AssessmentCard,
  BatchBox,
  ClassTile,
  CourseHero,
  CourseTile,
  FileChip,
  FinanceBox,
  KpiCard,
  MockCard,
  PayRing,
  StatusTag,
  TeamsLinkBox,
  WhatsAppLink,
} from "@/components/kit";
import { formatMoney } from "@/lib/money";
import { InteractiveDemos } from "./interactive-demos";

export const metadata = { title: "UI kit" };

// Sample data only, from docs/SPEC.md A1.2. Nothing here is stored.
export default function UiKitPage() {
  return (
    <div className="space-y-10">
      <PageHeader
        title="UI kit"
        description="Phase 0 components with sample data. Resize below 900 px and 600 px to check the responsive rules (NFR-4.1)."
      />

      <Section title="CourseTile (FR-2.1)">
        <div className="grid gap-4 tab:grid-cols-2 xl:grid-cols-4">
          <CourseTile
            href="#"
            name="QS Practice"
            code="QSP"
            tone="navy"
            grouping="batch"
            groupCount={2}
            studentCount={48}
            overdueCount={3}
            runningGroup="B12"
          />
          <CourseTile
            href="#"
            name="Advanced QS'ing"
            code="AQS"
            tone="coral"
            grouping="batch"
            groupCount={1}
            studentCount={22}
            overdueCount={1}
            runningGroup="A3"
          />
          <CourseTile
            href="#"
            name="Applied AI for Quantity Surveyors and Construction Professionals"
            code="AI"
            tone="midnight"
            grouping="batch"
            groupCount={1}
            studentCount={17}
            overdueCount={0}
          />
          <CourseTile
            href="#"
            name="Mock Interview Program"
            code="MIP"
            tone="ember"
            grouping="session"
            groupCount={3}
            studentCount={31}
            overdueCount={2}
            runningGroup="Nov 2026 APC"
          />
        </div>
      </Section>

      <Section title="CourseHero with KPI strip (FR-3.1)">
        <CourseHero
          name="QS Practice"
          code="QSP"
          tone="navy"
          kpis={[
            { label: "Batches", value: "2" },
            { label: "Students", value: "48" },
            { label: "Total fee", value: formatMoney("2400000", "LKR") },
            { label: "Paid", value: formatMoney("1850000", "LKR") },
            { label: "Outstanding", value: formatMoney("550000", "LKR") },
          ]}
        />
      </Section>

      <Section title="BatchBox (FR-3.2)">
        <div className="grid gap-4 tab:grid-cols-2 xl:grid-cols-3">
          <BatchBox
            href="#"
            code="B12"
            status="Running"
            startDate="2026-09-06T03:30:00Z"
            endDate="2027-01-31T03:30:00Z"
            classDays="Sat, Sun"
            classTime="7:30 PM"
            totalClasses={24}
            classesCompleted={15}
            studentCount={26}
          />
          <BatchBox
            href="#"
            code="B11"
            status="Completed"
            startDate="2026-03-07T03:30:00Z"
            endDate="2026-07-26T03:30:00Z"
            classDays="Sat, Sun"
            classTime="7:30 PM"
            totalClasses={24}
            classesCompleted={24}
            studentCount={22}
          />
          <BatchBox href="#" code="B13" status="Upcoming" studentCount={0} />
        </div>
      </Section>

      <Section title="KpiCard">
        <div className="grid gap-4 tab:grid-cols-3">
          <KpiCard label="Students" value="118" icon={Users} hint="Across 4 courses" />
          <KpiCard
            label="Paid this month"
            value={formatMoney("412500", "LKR")}
            icon={Banknote}
            tone="success"
          />
          <KpiCard
            label="Overdue"
            value={formatMoney("96000", "LKR")}
            icon={TrendingUp}
            tone="danger"
            hint="6 instalments"
          />
        </div>
      </Section>

      <Section title="PayRing and FinanceBox (FR-2.2, FR-2.3)">
        <div className="grid gap-5 lg:grid-cols-2">
          <PayRing total="5320000" paid="4012000" outstanding="1308000" paidPercent={75} />
          <FinanceBox
            year={2026}
            income="4012000"
            expenses="1385500"
            profitBeforeTax="2626500"
            tax="787950"
            profitAfterTax="1838550"
          />
        </div>
      </Section>

      <Section title="StatusTag">
        <div className="flex flex-wrap gap-2">
          {[
            "Paid",
            "Part paid",
            "Due",
            "Overdue",
            "Pending",
            "Awaiting check",
            "Confirmed",
            "Rejected",
            "Upcoming",
            "Today",
            "Completed",
            "Scheduled",
            "Cancelled",
            "No-show",
            "Sent",
            "Not submitted",
            "Submitted",
            "Marked",
            "Late",
          ].map((s) => (
            <StatusTag key={s}>{s}</StatusTag>
          ))}
        </div>
      </Section>

      <Section title="ClassTile: empty, upcoming, today, done (FR-5.1)">
        <div className="grid gap-4 tab:grid-cols-2 xl:grid-cols-4">
          <ClassTile
            number={1}
            topic="Introduction to QS practice"
            startsAt="2026-09-06T14:00:00Z"
            state="done"
            fileCount={3}
          />
          <ClassTile
            number={15}
            topic="Measurement of substructure"
            startsAt="2026-12-07T14:00:00Z"
            state="today"
            fileCount={1}
            meetingLink="https://teams.microsoft.com/l/meetup-join/example"
          />
          <ClassTile
            number={16}
            topic="Bills of quantities"
            startsAt="2026-12-13T14:00:00Z"
            state="upcoming"
            meetingLink="https://zoom.us/j/123"
          />
          <ClassTile number={17} state="empty" />
        </div>
      </Section>

      <Section title="MockCard and TeamsLinkBox (FR-10.3, FR-10.4)">
        <div className="grid gap-4 lg:grid-cols-2">
          <MockCard
            number={1}
            startsAt="2026-11-20T13:00:00Z"
            candidateTimeZone="Asia/Riyadh"
            kind="Technical"
            interviewer="Senior QS panel"
            status="Completed"
            reportStatus="Overdue"
          />
          <MockCard
            number={2}
            startsAt="2026-12-10T13:00:00Z"
            candidateTimeZone="Asia/Dubai"
            kind="Commercial"
            status="Scheduled"
          >
            <TeamsLinkBox url="https://teams.microsoft.com/l/meetup-join/example" />
          </MockCard>
        </div>
        <div className="mt-4">
          <TeamsLinkBox url={null} />
        </div>
      </Section>

      <Section title="AssessmentCard (FR-11.1, FR-11.2)">
        <div className="grid gap-4 tab:grid-cols-2 xl:grid-cols-3">
          <AssessmentCard
            moduleNo={1}
            title="Cost planning"
            dueDate="2026-10-15T18:29:00Z"
            totalMarks={100}
            status="Marked"
            mark={78}
          />
          <AssessmentCard
            moduleNo={2}
            title="Contract administration"
            dueDate="2026-11-15T18:29:00Z"
            totalMarks={100}
            status="Submitted"
            late
          />
          <AssessmentCard
            moduleNo={3}
            title="Final accounts"
            dueDate="2026-12-01T18:29:00Z"
            totalMarks={100}
            status="Overdue"
          />
        </div>
      </Section>

      <Section title="FileChip and WhatsAppLink (FR-17.3, FR-18.2)">
        <div className="flex flex-wrap items-center gap-3">
          <FileChip name="Class-15-substructure.pptx" size={4_200_000} href="#" />
          <FileChip name="BOQ-template.xlsx" size={88_000} />
          <FileChip name="Receipt.pdf" size={420_000} />
          <WhatsAppLink phone="+94 76 313 6718" />
          <WhatsAppLink
            phone="+94763136718"
            message="Hi, your Payment 2 for QS Practice B12 is overdue."
            variant="button"
          >
            Remind
          </WhatsAppLink>
        </div>
      </Section>

      <InteractiveDemos />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}
