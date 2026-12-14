import Link from "next/link";
import { Search } from "lucide-react";
import { ExportButton, Pager, StackTable, StatusTag } from "@/components/kit";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireAdmin } from "@/server/auth/guards";
import { listCourses } from "@/server/services/courses";
import { searchStudents, STUDENT_PAGE_SIZE } from "@/server/services/students";

export const metadata = { title: "Students" };

const UUID = /^[0-9a-f-]{36}$/i;

/** FR-4.4: search every student by name, email, phone or batch, and filter by course. */
export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; course?: string; page?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 100);
  const courseId = sp.course && UUID.test(sp.course) ? sp.course : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, courses] = await Promise.all([
    searchStudents({ q, courseId, page }),
    listCourses(),
  ]);
  const pages = Math.max(1, Math.ceil(total / STUDENT_PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Students"
        description={`${total} ${total === 1 ? "student" : "students"}${q || courseId ? " found" : " across all courses"}. Add a student from a batch's Student details page.`}
        actions={<ExportButton table="students" query={{ q, course: courseId }} />}
      />
      <form method="get" role="search" className="mb-4 flex flex-col gap-2 tab:flex-row">
        <label htmlFor="q" className="sr-only">
          Search students
        </label>
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Name, email, phone or batch code"
          className="tab:flex-1"
        />
        <label htmlFor="course" className="sr-only">
          Course
        </label>
        <select
          id="course"
          name="course"
          defaultValue={courseId ?? ""}
          className="h-10 max-w-64 rounded-lg border border-line bg-white px-3 text-sm"
        >
          <option value="">All courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <Button type="submit">
          <Search /> Search
        </Button>
      </form>
      <StackTable
        caption="Students"
        rows={rows}
        rowKey={(r) => r.id}
        emptyText={
          q || courseId
            ? "No students match."
            : "No students yet. Approve a registration to add the first."
        }
        columns={[
          {
            key: "name",
            header: "Name",
            primary: true,
            cell: (r) => (
              <span className="inline-flex items-center gap-2">
                <Link
                  href={`/admin/students/${r.id}`}
                  className="font-medium text-primary hover:underline"
                >
                  {r.fullName}
                </Link>
                {!r.user.active && <StatusTag>Inactive</StatusTag>}
              </span>
            ),
          },
          {
            key: "email",
            header: "Email",
            cell: (r) => (
              <span title={r.email} className="block max-w-[16rem] truncate">
                {r.email}
              </span>
            ),
          },
          { key: "whatsapp", header: "WhatsApp", cell: (r) => r.whatsapp },
          {
            key: "enrolments",
            header: "Courses",
            cell: (r) =>
              r.enrolments.length ? (
                <span className="inline-flex flex-wrap justify-end gap-1 tab:justify-start">
                  {r.enrolments.map((e) => (
                    <Link
                      key={e.id}
                      href={`/admin/courses/${e.batch.course.id}/${e.batch.id}`}
                      className="rounded-full bg-primary-50 px-2 py-0.5 text-xs text-primary-800 hover:underline"
                    >
                      {e.batch.course.code} · {e.batch.code}
                    </Link>
                  ))}
                </span>
              ) : (
                "—"
              ),
          },
        ]}
      />
      <Pager page={page} pages={pages} query={{ q, course: courseId }} />
    </>
  );
}
