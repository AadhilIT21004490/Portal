import "server-only";
import { prisma } from "@/server/db";
import { classLabel } from "@/server/class-schedule";
import { mockLabel } from "@/lib/mocks";

/** FR-2.6: classes and mock interviews in the next 14 days. */

export interface ComingUpItem {
  id: string;
  kind: "class" | "mock";
  startsAt: Date;
  title: string;
  detail: string;
  href: string;
}

const DAY_MS = 24 * 3600_000;
const live = { archivedAt: null };

export async function comingUp(now = new Date(), days = 14, take = 12): Promise<ComingUpItem[]> {
  // From an hour ago, so a class or mock in progress still shows.
  const range = {
    gte: new Date(now.getTime() - 3600_000),
    lte: new Date(now.getTime() + days * DAY_MS),
  };
  const [classes, mocks] = await Promise.all([
    prisma.classSession.findMany({
      where: { ...live, startsAt: range, batch: { ...live, course: live } },
      orderBy: { startsAt: "asc" },
      take,
      select: {
        id: true,
        number: true,
        topic: true,
        startsAt: true,
        batch: {
          select: { id: true, code: true, courseId: true, course: { select: { code: true } } },
        },
      },
    }),
    prisma.mock.findMany({
      where: {
        ...live,
        status: "scheduled",
        startsAt: range,
        enrolment: { ...live, status: "active", batch: { ...live, course: live } },
      },
      orderBy: { startsAt: "asc" },
      take,
      select: {
        id: true,
        number: true,
        startsAt: true,
        enrolment: {
          select: {
            student: { select: { fullName: true } },
            batch: { select: { id: true, code: true, courseId: true } },
          },
        },
      },
    }),
  ]);
  const items: ComingUpItem[] = [
    ...classes.map((c) => ({
      id: c.id,
      kind: "class" as const,
      startsAt: c.startsAt!,
      title: `${classLabel(c.number)}${c.topic ? `: ${c.topic}` : ""}`,
      detail: `${c.batch.course.code} ${c.batch.code}`,
      href: `/admin/courses/${c.batch.courseId}/${c.batch.id}/classes`,
    })),
    ...mocks.map((m) => ({
      id: m.id,
      kind: "mock" as const,
      startsAt: m.startsAt!,
      title: `${mockLabel(m.number)} · ${m.enrolment.student.fullName}`,
      detail: `Mock Interview ${m.enrolment.batch.code}`,
      href: `/admin/courses/${m.enrolment.batch.courseId}/${m.enrolment.batch.id}/schedule`,
    })),
  ];
  return items.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).slice(0, take);
}
