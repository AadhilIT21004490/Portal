import { colomboInputs } from "@/lib/dates";
import type { MockStatusValue, VerdictValue } from "@/lib/mocks";
import type { FileView, MockView } from "@/server/services/mocks";

/**
 * Plain data for the mock interview client components (FR-10.3 to FR-10.7).
 * A plain module, so server pages can call it (see CLAUDE.md on "use client").
 */

export interface ScoreData {
  technical: number;
  measurement: number;
  commercial: number;
  communication: number;
  confidence: number;
  total: number;
  strengths: string | null;
  improve: string | null;
  verdict: VerdictValue | null;
  published: boolean;
}

export interface MockData {
  id: string;
  number: number;
  kind: string | null;
  interviewer: string | null;
  startsAt: string | null;
  date: string;
  time: string;
  teamsLink: string | null;
  status: MockStatusValue;
  notes: string | null;
  reportStatus: "Sent" | "Pending" | "Overdue" | null;
  files: FileView[];
  report: FileView | null;
  score: ScoreData | null;
}

export interface MockSlotData {
  enrolmentId: string;
  candidate: string;
  timezone: string | null;
  number: number;
  mock: MockData | null;
}

export function mockData(m: MockView): MockData {
  const start = colomboInputs(m.startsAt);
  return {
    id: m.id,
    number: m.number,
    kind: m.kind,
    interviewer: m.interviewer,
    startsAt: m.startsAt?.toISOString() ?? null,
    date: start.date,
    time: start.time,
    teamsLink: m.teamsLink,
    status: m.status,
    notes: m.notes,
    reportStatus: m.reportStatus,
    files: m.files,
    report: m.report,
    score: m.score,
  };
}

/** Mock 1..package for a candidate, booked or not. */
export function mockSlots(c: {
  enrolmentId: string;
  name: string;
  timezone: string | null;
  mockPackage: number;
  mocks: MockView[];
}): MockSlotData[] {
  const count = Math.max(c.mockPackage, ...c.mocks.map((m) => m.number), 0);
  return Array.from({ length: Math.min(count, 3) }, (_, i) => {
    const m = c.mocks.find((x) => x.number === i + 1);
    return {
      enrolmentId: c.enrolmentId,
      candidate: c.name,
      timezone: c.timezone,
      number: i + 1,
      mock: m ? mockData(m) : null,
    };
  });
}
