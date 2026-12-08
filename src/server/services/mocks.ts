import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { later } from "@/server/background";
import { isUniqueViolation, prisma, TX_OPTIONS } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { formatDateTime } from "@/lib/dates";
import { mockLabel, SCORE_CRITERIA } from "@/lib/mocks";
import { notify } from "@/server/services/notifications";
import { mockReportStatus } from "@/server/status";
import type { MockInput, ScoreInput } from "@/server/validation/mocks";

/**
 * Mock Interview Program (FR-10.2 to FR-10.8). A candidate's enrolment holds
 * up to its package of mocks (1 to 3). Uploading a mock's report marks it
 * Sent (FR-10.4); Pending / Overdue come from src/server/status.ts.
 */

export class MockError extends Error {}

export const MOCK_FILE = "mock_file";
export const MOCK_REPORT = "mock_report";
export const CANDIDATE_MATERIAL = "candidate_material";
export const STUDENT_MOCKS_LINK = "/portal/mocks";

const live = { archivedAt: null };

export interface FileView {
  id: string;
  name: string;
  size: number | null;
}

/** Ready files of one owner type, grouped by owner id. */
export async function filesByOwner(ownerType: string, ownerIds: string[]) {
  const map = new Map<string, FileView[]>();
  if (!ownerIds.length) return map;
  const files = await prisma.file.findMany({
    where: { ownerType, ownerId: { in: ownerIds }, status: "ready", ...live },
    orderBy: { createdAt: "asc" },
    select: { id: true, ownerId: true, name: true, size: true },
  });
  for (const f of files) {
    const list = map.get(f.ownerId!) ?? [];
    list.push({ id: f.id, name: f.name, size: f.size });
    map.set(f.ownerId!, list);
  }
  return map;
}

export function scoreTotal(s: Record<(typeof SCORE_CRITERIA)[number]["key"], number>) {
  return SCORE_CRITERIA.reduce((n, c) => n + s[c.key], 0);
}

/** Mocks of some enrolments, with files, report, score sheet and report status. */
export async function mocksOfEnrolments(enrolmentIds: string[], now = new Date()) {
  const mocks = enrolmentIds.length
    ? await prisma.mock.findMany({
        where: { enrolmentId: { in: enrolmentIds }, ...live },
        include: { score: true },
        orderBy: { number: "asc" },
      })
    : [];
  const ids = mocks.map((m) => m.id);
  const [files, reports] = await Promise.all([
    filesByOwner(MOCK_FILE, ids),
    filesByOwner(MOCK_REPORT, ids),
  ]);
  const byEnrolment = new Map<string, MockView[]>();
  for (const m of mocks) {
    const score = m.score && !m.score.archivedAt ? m.score : null;
    const view = {
      id: m.id,
      number: m.number,
      kind: m.kind,
      interviewer: m.interviewer,
      startsAt: m.startsAt,
      teamsLink: m.teamsLink,
      status: m.status,
      notes: m.notes,
      reportSentAt: m.reportSentAt,
      reportStatus: mockReportStatus(m, now),
      files: files.get(m.id) ?? [],
      report: reports.get(m.id)?.at(-1) ?? null,
      score: score && {
        technical: score.technical,
        measurement: score.measurement,
        commercial: score.commercial,
        communication: score.communication,
        confidence: score.confidence,
        total: scoreTotal(score),
        strengths: score.strengths,
        improve: score.improve,
        verdict: score.verdict,
        published: score.published,
      },
    };
    const list = byEnrolment.get(m.enrolmentId) ?? [];
    list.push(view);
    byEnrolment.set(m.enrolmentId, list);
  }
  return byEnrolment;
}

export type MockView = {
  id: string;
  number: number;
  kind: string | null;
  interviewer: string | null;
  startsAt: Date | null;
  teamsLink: string | null;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
  notes: string | null;
  reportSentAt: Date | null;
  reportStatus: ReturnType<typeof mockReportStatus>;
  files: FileView[];
  report: FileView | null;
  score: {
    technical: number;
    measurement: number;
    commercial: number;
    communication: number;
    confidence: number;
    total: number;
    strengths: string | null;
    improve: string | null;
    verdict: "interview_ready" | "nearly_ready" | "needs_practice" | null;
    published: boolean;
  } | null;
};

/** FR-10.2, FR-10.3: active candidates of a session with their mocks and study materials. */
export async function sessionCandidates(batchId: string, now = new Date()) {
  const enrolments = await prisma.enrolment.findMany({
    where: { batchId, status: "active", ...live, student: live },
    include: { student: true },
    orderBy: { student: { fullName: "asc" } },
  });
  const ids = enrolments.map((e) => e.id);
  const [mocks, materials] = await Promise.all([
    mocksOfEnrolments(ids, now),
    filesByOwner(CANDIDATE_MATERIAL, ids),
  ]);
  return enrolments.map((e) => ({
    enrolmentId: e.id,
    studentId: e.studentId,
    name: e.student.fullName,
    email: e.student.email,
    whatsapp: e.student.whatsapp,
    timezone: e.student.timezone,
    targetRole: e.student.targetRole,
    experienceYears: e.student.experienceYears,
    mockPackage: e.mockPackage ?? 0,
    mocks: mocks.get(e.id) ?? [],
    materials: materials.get(e.id) ?? [],
  }));
}
export type SessionCandidate = Awaited<ReturnType<typeof sessionCandidates>>[number];

async function candidateEnrolment(enrolmentId: string) {
  const e = await prisma.enrolment.findFirst({
    where: { id: enrolmentId, ...live, batch: live },
    include: {
      batch: { include: { course: true } },
      student: { include: { user: { select: { id: true, email: true, active: true } } } },
    },
  });
  if (!e || e.batch.course.type !== "mock_interview" || e.batch.course.archivedAt)
    throw new MockError("Candidate not found");
  return e;
}

async function liveMock(mockId: string) {
  const m = await prisma.mock.findFirst({
    where: { id: mockId, ...live, enrolment: { ...live, batch: live } },
    include: {
      enrolment: {
        include: {
          batch: { include: { course: true } },
          student: { include: { user: { select: { id: true, email: true, active: true } } } },
        },
      },
    },
  });
  if (!m) throw new MockError("Mock not found");
  return m;
}

/**
 * Book or change one mock (FR-10.3). The number must be within the package
 * bought. With notify, the candidate gets a portal notification when the date
 * is new or changed. Returns the mock id and whether the candidate was told.
 */
export async function saveMock(
  ctx: RequestContext,
  enrolmentId: string,
  number: number,
  input: MockInput,
) {
  const e = await candidateEnrolment(enrolmentId);
  if (e.status !== "active") throw new MockError("This candidate has withdrawn");
  const bought = e.mockPackage ?? 0;
  if (!Number.isInteger(number) || number < 1 || number > Math.min(3, bought))
    throw new MockError(
      `${e.student.fullName} bought ${bought} mock${bought === 1 ? "" : "s"}: change the package first`,
    );
  const data = {
    kind: input.kind ?? null,
    interviewer: input.interviewer ?? null,
    startsAt: input.startsAt,
    teamsLink: input.teamsLink ?? null,
    status: input.status,
    notes: input.notes ?? null,
  };
  const existing = await prisma.mock.findFirst({
    where: { enrolmentId, number, ...live },
    select: { id: true, startsAt: true },
  });
  let mockId: string;
  try {
    mockId = existing
      ? (await ctx.db.mock.update({ where: { id: existing.id }, data })).id
      : (await ctx.db.mock.create({ data: { enrolmentId, number, ...data } })).id;
  } catch (err) {
    if (isUniqueViolation(err)) throw new MockError("This mock was just booked: reload the page");
    throw err;
  }
  const dateChanged = existing?.startsAt?.getTime() !== input.startsAt.getTime();
  const told = input.notify && dateChanged && input.status === "scheduled" && e.student.user.active;
  if (told) {
    await notify([e.student.user.id], {
      type: existing?.startsAt ? "mock_rescheduled" : "mock_scheduled",
      title: `${mockLabel(number)} ${existing?.startsAt ? "moved to" : "is on"} ${formatDateTime(input.startsAt)} (Sri Lanka time)`,
      body: `${e.batch.course.name} ${e.batch.code}`,
      link: STUDENT_MOCKS_LINK,
    });
  }
  return { mockId, told };
}

/** Archive a mock with its files and score sheet (NFR-5.3). */
export async function archiveMock(ctx: RequestContext, mockId: string) {
  await liveMock(mockId);
  const now = new Date();
  await ctx.db.$transaction(async (tx) => {
    await tx.mock.update({ where: { id: mockId }, data: { archivedAt: now } });
    await tx.mockScore.updateMany({ where: { mockId, ...live }, data: { archivedAt: now } });
    await tx.file.updateMany({
      where: { ownerType: { in: [MOCK_FILE, MOCK_REPORT] }, ownerId: mockId, ...live },
      data: { archivedAt: now },
    });
  }, TX_OPTIONS);
}

/**
 * FR-10.4: called when a report upload finishes. The report replaces any
 * earlier one, the mock is marked Sent, and the candidate is told in the
 * portal and by email.
 */
export async function reportUploaded(ctx: RequestContext, mockId: string, fileId: string) {
  const m = await liveMock(mockId);
  const now = new Date();
  await ctx.db.file.updateMany({
    where: { ownerType: MOCK_REPORT, ownerId: mockId, id: { not: fileId }, ...live },
    data: { archivedAt: now },
  });
  await ctx.db.mock.update({ where: { id: mockId }, data: { reportSentAt: now } });
  const { student, batch } = m.enrolment;
  if (m.enrolment.status !== "active" || !student.user.active) return;
  const label = mockLabel(m.number);
  await notify([student.user.id], {
    type: "mock_report",
    title: `Your ${label} report is ready`,
    body: `${batch.course.name} ${batch.code}`,
    link: STUDENT_MOCKS_LINK,
  });
  const appUrl = env().APP_URL;
  later(`mock ${mockId} report email`, async () => {
    try {
      await sendTemplate("mock_report_sent", student.user.email, {
        name: student.fullName,
        mock: label,
        action_url: `${appUrl}${STUDENT_MOCKS_LINK}`,
      });
    } catch (e) {
      console.error(`[mocks] report email for mock ${mockId} failed`, e);
    }
  });
}

/** Remove an interview file or the report. Removing the report makes it unsent again. */
export async function archiveMockFile(ctx: RequestContext, mockId: string, fileId: string) {
  await liveMock(mockId);
  const file = await prisma.file.findFirst({
    where: { id: fileId, ownerType: { in: [MOCK_FILE, MOCK_REPORT] }, ownerId: mockId, ...live },
    select: { id: true, ownerType: true },
  });
  if (!file) throw new MockError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
  if (file.ownerType === MOCK_REPORT) {
    const left = await prisma.file.count({
      where: { ownerType: MOCK_REPORT, ownerId: mockId, status: "ready", ...live },
    });
    if (!left) await ctx.db.mock.update({ where: { id: mockId }, data: { reportSentAt: null } });
  }
}

/** FR-10.7: create or update a mock's score sheet. */
export async function saveScore(ctx: RequestContext, mockId: string, input: ScoreInput) {
  await liveMock(mockId);
  const data = {
    technical: input.technical,
    measurement: input.measurement,
    commercial: input.commercial,
    communication: input.communication,
    confidence: input.confidence,
    strengths: input.strengths ?? null,
    improve: input.improve ?? null,
    verdict: input.verdict ?? null,
    published: input.published,
    archivedAt: null,
  };
  await ctx.db.mockScore.upsert({ where: { mockId }, create: { mockId, ...data }, update: data });
}

/** Remove one study material of a candidate (FR-10.5). */
export async function archiveCandidateMaterial(
  ctx: RequestContext,
  enrolmentId: string,
  fileId: string,
) {
  await candidateEnrolment(enrolmentId);
  const file = await prisma.file.findFirst({
    where: { id: fileId, ownerType: CANDIDATE_MATERIAL, ownerId: enrolmentId, ...live },
    select: { id: true },
  });
  if (!file) throw new MockError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}

/**
 * FR-2.4: reports Pending or Overdue, per live session. Only mocks already
 * held and not yet reported can be either, so only those are loaded.
 */
export async function mockReportAlerts(now = new Date()) {
  const mocks = await prisma.mock.findMany({
    where: {
      ...live,
      reportSentAt: null,
      startsAt: { lte: now },
      status: { in: ["scheduled", "completed"] },
      enrolment: { ...live, status: "active", batch: { ...live, course: live } },
    },
    select: {
      startsAt: true,
      status: true,
      reportSentAt: true,
      enrolment: {
        select: {
          batch: {
            select: { id: true, code: true, courseId: true, course: { select: { code: true } } },
          },
        },
      },
    },
  });
  const bySession = new Map<
    string,
    { courseId: string; batchId: string; code: string; pending: number; overdue: number }
  >();
  for (const m of mocks) {
    const status = mockReportStatus(m, now);
    if (status !== "Pending" && status !== "Overdue") continue;
    const b = m.enrolment.batch;
    const row = bySession.get(b.id) ?? {
      courseId: b.courseId,
      batchId: b.id,
      code: `${b.course.code} ${b.code}`,
      pending: 0,
      overdue: 0,
    };
    if (status === "Overdue") row.overdue++;
    else row.pending++;
    bySession.set(b.id, row);
  }
  return [...bySession.values()];
}
