import "server-only";
import type { RequestContext } from "@/server/auth/guards";
import { later } from "@/server/background";
import { isUniqueViolation, prisma, TX_OPTIONS, type Db } from "@/server/db";
import { sendTemplate } from "@/server/email/send";
import { env } from "@/server/env";
import { parseDateInput } from "@/lib/dates";
import { MODULE_COUNT } from "@/lib/courses";
import { formatMark } from "@/lib/mocks";
import { filesByOwner, type FileView } from "@/server/services/mocks";
import { notify, notifyAdmins } from "@/server/services/notifications";
import { assessmentStatus, colomboToday, isLateSubmission } from "@/server/status";
import type { AssessmentInput, MarkInput, StudentSubmissionInput } from "@/server/validation/mocks";

/**
 * Advanced QS'ing module assessments (FR-11.1 to FR-11.3, FR-15.9). Six per
 * batch of a course with assessments. Every submitted version is kept; once a
 * version is marked, no new version can be added.
 */

export class AssessmentError extends Error {}

export const ASSESSMENT_PAPER = "assessment_paper";
export const SUBMISSION_DRAFT = "submission_draft";
export const SUBMISSION_FILE = "submission_file";
export const MARKED_SCRIPT = "marked_script";
export const STUDENT_ASSESSMENTS_LINK = "/portal/assessments";

const live = { archivedAt: null };

/**
 * Create the six module assessments a batch is missing, titled from the
 * course's module names. Does nothing for courses without assessments.
 * Returns how many were added.
 */
export async function ensureAssessments(db: Db, batchId: string) {
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, ...live },
    include: { course: true, assessments: { where: live, select: { moduleNo: true } } },
  });
  if (!batch?.course.hasAssessments) return 0;
  const have = new Set(batch.assessments.map((a) => a.moduleNo));
  let added = 0;
  for (let n = 1; n <= MODULE_COUNT; n++) {
    if (have.has(n)) continue;
    try {
      await db.assessment.create({
        data: {
          batchId,
          moduleNo: n,
          title: batch.course.moduleNames[n - 1]?.trim() || `Module ${n}`,
        },
      });
      added++;
    } catch (e) {
      // Another request added it at the same moment.
      if (!isUniqueViolation(e)) throw e;
    }
  }
  return added;
}

export async function listAssessments(batchId: string) {
  const rows = await prisma.assessment.findMany({
    where: { batchId, ...live },
    orderBy: { moduleNo: "asc" },
  });
  const papers = await filesByOwner(
    ASSESSMENT_PAPER,
    rows.map((r) => r.id),
  );
  return rows.map((a) => ({
    id: a.id,
    moduleNo: a.moduleNo,
    title: a.title,
    instructions: a.instructions,
    dueDate: a.dueDate,
    totalMarks: a.totalMarks,
    onlineLink: a.onlineLink,
    papers: papers.get(a.id) ?? [],
  }));
}
export type AssessmentView = Awaited<ReturnType<typeof listAssessments>>[number];

export interface VersionView {
  id: string;
  version: number;
  submittedAt: Date;
  note: string | null;
  late: boolean;
  /** Added by ACL from work received by email or WhatsApp. */
  byAcl: boolean;
  mark: string | null;
  feedback: string | null;
  markedAt: Date | null;
  files: FileView[];
  markedScripts: FileView[];
}

/** Versions of some enrolments' work for some assessments, keyed "assessmentId:enrolmentId", newest first. */
async function versionsOf(
  assessments: { id: string; dueDate: Date | null }[],
  enrolments: { id: string; userId: string }[],
) {
  const map = new Map<string, VersionView[]>();
  if (!assessments.length || !enrolments.length) return map;
  const rows = await prisma.submission.findMany({
    where: {
      assessmentId: { in: assessments.map((a) => a.id) },
      enrolmentId: { in: enrolments.map((e) => e.id) },
      ...live,
    },
    orderBy: { version: "desc" },
  });
  const ids = rows.map((r) => r.id);
  const [files, scripts] = await Promise.all([
    filesByOwner(SUBMISSION_FILE, ids),
    filesByOwner(MARKED_SCRIPT, ids),
  ]);
  const due = new Map(assessments.map((a) => [a.id, a.dueDate]));
  const owner = new Map(enrolments.map((e) => [e.id, e.userId]));
  for (const s of rows) {
    const key = `${s.assessmentId}:${s.enrolmentId}`;
    const list = map.get(key) ?? [];
    list.push({
      id: s.id,
      version: s.version,
      submittedAt: s.submittedAt,
      note: s.note,
      late: isLateSubmission(s.submittedAt, due.get(s.assessmentId) ?? null),
      byAcl: s.submittedById !== owner.get(s.enrolmentId),
      mark: s.mark ? formatMark(s.mark) : null,
      feedback: s.feedback,
      markedAt: s.markedAt,
      files: files.get(s.id) ?? [],
      markedScripts: scripts.get(s.id) ?? [],
    });
    map.set(key, list);
  }
  return map;
}

function cellOf(a: AssessmentView, versions: VersionView[], today: Date) {
  const marked = versions.find((v) => v.markedAt) ?? null;
  return {
    assessmentId: a.id,
    status: assessmentStatus(a.dueDate, versions, today),
    /** The version that counts: the marked one, else the newest. */
    current: marked ?? versions[0] ?? null,
    late: (marked ?? versions[0])?.late ?? false,
    versions,
  };
}
export type AssessmentCell = ReturnType<typeof cellOf>;

/** FR-11.2: every active student of a batch against its six assessments. */
export async function batchAssessmentGrid(batchId: string, now = new Date()) {
  const assessments = await listAssessments(batchId);
  const enrolments = await prisma.enrolment.findMany({
    where: { batchId, status: "active", ...live, student: live },
    include: { student: { select: { id: true, fullName: true, userId: true } } },
    orderBy: { student: { fullName: "asc" } },
  });
  const versions = await versionsOf(
    assessments,
    enrolments.map((e) => ({ id: e.id, userId: e.student.userId })),
  );
  const today = colomboToday(now);
  return {
    assessments,
    students: enrolments.map((e) => ({
      enrolmentId: e.id,
      studentId: e.student.id,
      name: e.student.fullName,
      cells: assessments.map((a) => cellOf(a, versions.get(`${a.id}:${e.id}`) ?? [], today)),
    })),
  };
}
export type AssessmentGrid = Awaited<ReturnType<typeof batchAssessmentGrid>>;

/** FR-15.9: one student's six assessments with their own versions. */
export async function enrolmentAssessments(
  enrolment: { id: string; batchId: string; userId: string },
  now = new Date(),
) {
  const assessments = await listAssessments(enrolment.batchId);
  const versions = await versionsOf(assessments, [{ id: enrolment.id, userId: enrolment.userId }]);
  const today = colomboToday(now);
  return assessments.map((a) => ({
    ...a,
    ...cellOf(a, versions.get(`${a.id}:${enrolment.id}`) ?? [], today),
  }));
}

async function liveAssessment(id: string) {
  const a = await prisma.assessment.findFirst({
    where: { id, ...live, batch: { ...live, course: live } },
    include: { batch: { include: { course: true } } },
  });
  if (!a) throw new AssessmentError("Assessment not found");
  return a;
}

/** FR-11.1: title, instructions, due date, total marks and online-form link. */
export async function updateAssessment(ctx: RequestContext, id: string, input: AssessmentInput) {
  const a = await liveAssessment(id);
  const marked = await prisma.submission.aggregate({
    where: { assessmentId: id, ...live, markedAt: { not: null } },
    _max: { mark: true },
  });
  if (marked._max.mark && marked._max.mark.greaterThan(input.totalMarks))
    throw new AssessmentError(
      `A student already has ${formatMark(marked._max.mark)}: total marks cannot be lower`,
    );
  await ctx.db.assessment.update({
    where: { id: a.id },
    data: {
      title: input.title,
      instructions: input.instructions ?? null,
      dueDate: input.dueDate ? parseDateInput(input.dueDate) : null,
      totalMarks: input.totalMarks,
      onlineLink: input.onlineLink ?? null,
    },
  });
}

/** Remove a question paper file. */
export async function archiveAssessmentFile(
  ctx: RequestContext,
  assessmentId: string,
  fileId: string,
) {
  await liveAssessment(assessmentId);
  const file = await prisma.file.findFirst({
    where: { id: fileId, ownerType: ASSESSMENT_PAPER, ownerId: assessmentId, ...live },
    select: { id: true },
  });
  if (!file) throw new AssessmentError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}

async function versionsSoFar(assessmentId: string, enrolmentId: string) {
  return prisma.submission.findMany({
    where: { assessmentId, enrolmentId, ...live },
    orderBy: { version: "desc" },
    select: { id: true, version: true, markedAt: true },
  });
}

/** Create the next version; the unique index stops two at once. */
async function createVersion(
  db: Pick<Db, "submission">,
  data: { assessmentId: string; enrolmentId: string; note: string | null; submittedById: string },
) {
  const versions = await versionsSoFar(data.assessmentId, data.enrolmentId);
  if (versions.some((v) => v.markedAt))
    throw new AssessmentError("This work is already marked: no new version can be added");
  try {
    return await db.submission.create({
      data: { ...data, version: (versions[0]?.version ?? 0) + 1 },
    });
  } catch (e) {
    if (isUniqueViolation(e))
      throw new AssessmentError("Another version was just added: try again");
    throw e;
  }
}

/**
 * FR-11.3: ACL adds work received by email or WhatsApp as a new version, then
 * uploads its files to it. Returns the new submission's id.
 */
export async function addReceivedWork(
  ctx: RequestContext,
  assessmentId: string,
  enrolmentId: string,
  note: string | null,
) {
  const a = await liveAssessment(assessmentId);
  const e = await prisma.enrolment.findFirst({
    where: { id: enrolmentId, batchId: a.batchId, status: "active", ...live },
    select: { id: true },
  });
  if (!e) throw new AssessmentError("Student not found in this batch");
  const s = await createVersion(ctx.db, {
    assessmentId,
    enrolmentId,
    note: note ?? "Received by ACL",
    submittedById: ctx.user.id,
  });
  return s.id;
}

/**
 * FR-15.9, FR-11.2: a student submits the files they attached under a draft
 * key as a new version. Another student's assessment looks like a missing one.
 */
export async function submitAssessment(
  ctx: RequestContext,
  assessmentId: string,
  input: StudentSubmissionInput,
) {
  const a = await prisma.assessment.findFirst({
    where: { id: assessmentId, ...live, batch: { ...live, course: live } },
    include: { batch: { include: { course: true } } },
  });
  const e =
    a &&
    (await prisma.enrolment.findFirst({
      where: {
        batchId: a.batchId,
        status: "active",
        ...live,
        student: { userId: ctx.user.id, archivedAt: null },
      },
      include: { student: { select: { fullName: true } } },
    }));
  if (!a || !e) throw new AssessmentError("Assessment not found");
  const files = await prisma.file.findMany({
    where: {
      ownerType: SUBMISSION_DRAFT,
      ownerId: input.draftKey,
      uploadedById: ctx.user.id,
      status: "ready",
      ...live,
    },
    select: { id: true },
  });
  if (!files.length) throw new AssessmentError("Attach your work first");
  const s = await ctx.db.$transaction(async (tx) => {
    const created = await createVersion(tx, {
      assessmentId,
      enrolmentId: e.id,
      note: input.note ?? null,
      submittedById: ctx.user.id,
    });
    await tx.file.updateMany({
      where: { id: { in: files.map((f) => f.id) } },
      data: { ownerType: SUBMISSION_FILE, ownerId: created.id },
    });
    return created;
  }, TX_OPTIONS);
  const late = isLateSubmission(s.submittedAt, a.dueDate);
  await notifyAdmins({
    type: "assessment_submitted",
    title: `${e.student.fullName} submitted Module ${a.moduleNo}${s.version > 1 ? ` (version ${s.version})` : ""}${late ? ", late" : ""}`,
    body: `${a.batch.course.name} ${a.batch.code}: ${a.title}`,
    link: `/admin/courses/${a.batch.courseId}/${a.batchId}/assessments`,
  });
  return { version: s.version, late };
}

async function liveSubmission(id: string) {
  const s = await prisma.submission.findFirst({
    where: { id, ...live },
    include: {
      assessment: { include: { batch: { include: { course: true } } } },
      enrolment: {
        include: {
          student: { include: { user: { select: { id: true, email: true, active: true } } } },
        },
      },
    },
  });
  if (!s || s.assessment.archivedAt) throw new AssessmentError("Submission not found");
  return s;
}

/**
 * FR-11.3: mark the newest version (or change the mark already given). The
 * student is told in the portal and by email the first time it is marked.
 */
export async function markSubmission(ctx: RequestContext, submissionId: string, input: MarkInput) {
  const s = await liveSubmission(submissionId);
  const versions = await versionsSoFar(s.assessmentId, s.enrolmentId);
  const marked = versions.find((v) => v.markedAt);
  if (marked ? marked.id !== s.id : versions[0]?.id !== s.id)
    throw new AssessmentError("Mark the newest version");
  if (Number(input.mark) > s.assessment.totalMarks)
    throw new AssessmentError(`The mark cannot be more than ${s.assessment.totalMarks}`);
  await ctx.db.submission.update({
    where: { id: s.id },
    data: {
      mark: input.mark,
      feedback: input.feedback ?? null,
      markedAt: s.markedAt ?? new Date(),
      markedById: ctx.user.id,
    },
  });
  if (s.markedAt) return { told: false };
  const { student } = s.enrolment;
  if (s.enrolment.status !== "active" || !student.user.active) return { told: false };
  const moduleName = `Module ${s.assessment.moduleNo}: ${s.assessment.title}`;
  const mark = `${formatMark(input.mark)} / ${s.assessment.totalMarks}`;
  await notify([student.user.id], {
    type: "assessment_marked",
    title: `Module ${s.assessment.moduleNo} marked: ${mark}`,
    body: s.assessment.title,
    link: STUDENT_ASSESSMENTS_LINK,
  });
  const appUrl = env().APP_URL;
  later(`submission ${s.id} marked email`, async () => {
    try {
      await sendTemplate("assessment_marked", student.user.email, {
        name: student.fullName,
        module: moduleName,
        mark,
        action_url: `${appUrl}${STUDENT_ASSESSMENTS_LINK}`,
      });
    } catch (e) {
      console.error(`[assessments] marked email for submission ${s.id} failed`, e);
    }
  });
  return { told: true };
}

/** Remove a marked script or a file ACL added to received work. */
export async function archiveSubmissionFile(
  ctx: RequestContext,
  submissionId: string,
  fileId: string,
) {
  await liveSubmission(submissionId);
  const file = await prisma.file.findFirst({
    where: {
      id: fileId,
      ownerId: submissionId,
      ownerType: { in: [MARKED_SCRIPT, SUBMISSION_FILE] },
      ...live,
    },
    select: { id: true, ownerType: true, uploadedById: true },
  });
  // Students' own files stay: every version is kept as submitted (FR-11.2).
  if (!file || (file.ownerType === SUBMISSION_FILE && file.uploadedById !== ctx.user.id))
    throw new AssessmentError("File not found");
  await ctx.db.file.update({ where: { id: fileId }, data: { archivedAt: new Date() } });
}

/** FR-2.4: work waiting for a mark, per live batch (one per student and module). */
export async function submissionsToMark() {
  const groups = await prisma.submission.groupBy({
    by: ["assessmentId", "enrolmentId"],
    where: {
      ...live,
      assessment: { ...live, batch: { ...live, course: live } },
      enrolment: { ...live, status: "active" },
    },
    _max: { markedAt: true },
  });
  const waiting = groups.filter((g) => !g._max.markedAt);
  if (!waiting.length) return [];
  const assessments = await prisma.assessment.findMany({
    where: { id: { in: [...new Set(waiting.map((w) => w.assessmentId))] } },
    select: {
      id: true,
      batch: {
        select: { id: true, code: true, courseId: true, course: { select: { code: true } } },
      },
    },
  });
  const batchOf = new Map(assessments.map((a) => [a.id, a.batch]));
  const byBatch = new Map<
    string,
    { courseId: string; batchId: string; code: string; count: number }
  >();
  for (const w of waiting) {
    const b = batchOf.get(w.assessmentId)!;
    const row = byBatch.get(b.id) ?? {
      courseId: b.courseId,
      batchId: b.id,
      code: `${b.course.code} ${b.code}`,
      count: 0,
    };
    row.count++;
    byBatch.set(b.id, row);
  }
  return [...byBatch.values()];
}
