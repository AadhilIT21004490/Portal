import { formatDay, toDateInputValue } from "@/lib/dates";
import type { AssessmentCell, AssessmentView, VersionView } from "@/server/services/assessments";
import type { AssessmentStatus } from "@/server/status";

/**
 * Plain data for the assessment client components (FR-11.1 to FR-11.3).
 * A plain module, so server pages can call it.
 */

export interface FileData {
  id: string;
  name: string;
  size: number | null;
}

export interface AssessmentData {
  id: string;
  moduleNo: number;
  title: string;
  instructions: string | null;
  dueDate: string;
  dueLabel: string | null;
  totalMarks: number;
  onlineLink: string | null;
  papers: FileData[];
}

export interface VersionData {
  id: string;
  version: number;
  submittedAt: string;
  note: string | null;
  late: boolean;
  byAcl: boolean;
  mark: string | null;
  feedback: string | null;
  marked: boolean;
  files: FileData[];
  markedScripts: FileData[];
}

export interface CellData {
  assessmentId: string;
  status: AssessmentStatus;
  late: boolean;
  currentId: string | null;
  versions: VersionData[];
}

export function assessmentData(a: AssessmentView): AssessmentData {
  return {
    id: a.id,
    moduleNo: a.moduleNo,
    title: a.title,
    instructions: a.instructions,
    dueDate: toDateInputValue(a.dueDate),
    dueLabel: a.dueDate ? formatDay(a.dueDate) : null,
    totalMarks: a.totalMarks,
    onlineLink: a.onlineLink,
    papers: a.papers,
  };
}

export function versionData(v: VersionView): VersionData {
  return {
    id: v.id,
    version: v.version,
    submittedAt: v.submittedAt.toISOString(),
    note: v.note,
    late: v.late,
    byAcl: v.byAcl,
    mark: v.mark,
    feedback: v.feedback,
    marked: !!v.markedAt,
    files: v.files,
    markedScripts: v.markedScripts,
  };
}

export function cellData(c: AssessmentCell): CellData {
  return {
    assessmentId: c.assessmentId,
    status: c.status,
    late: c.late,
    currentId: c.current?.id ?? null,
    versions: c.versions.map(versionData),
  };
}
