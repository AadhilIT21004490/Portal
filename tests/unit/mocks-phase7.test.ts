import { describe, expect, it } from "vitest";
import { canUpload, readAccess } from "@/server/files-policy";
import { formatMark } from "@/lib/mocks";
import { assessmentStatus, isLateSubmission, mockReportStatus } from "@/server/status";
import {
  assessmentSchema,
  markSchema,
  mockSchema,
  scoreSchema,
  studentSubmissionSchema,
} from "@/server/validation/mocks";

const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
/** A Sri Lanka wall-clock time as a UTC instant. */
const lk = (ymd: string, hhmm: string) =>
  new Date(new Date(`${ymd}T${hhmm}:00Z`).getTime() - 5.5 * 3600_000);

describe("mock report status (FR-10.4)", () => {
  const mock = (startsAt: Date | null, status = "completed", reportSentAt: Date | null = null) => ({
    startsAt,
    status,
    reportSentAt,
  });
  const held = lk("2026-12-01", "10:00");

  it("is Sent once the report is uploaded, whatever the date", () => {
    expect(
      mockReportStatus(
        mock(held, "completed", lk("2026-12-09", "09:00")),
        lk("2026-12-20", "09:00"),
      ),
    ).toBe("Sent");
  });

  it("needs no report before the mock, without a date, or when cancelled or missed", () => {
    const now = lk("2026-12-01", "09:59");
    expect(mockReportStatus(mock(held, "scheduled"), now)).toBeNull();
    expect(mockReportStatus(mock(null, "scheduled"), now)).toBeNull();
    expect(mockReportStatus(mock(held, "cancelled"), lk("2026-12-20", "09:00"))).toBeNull();
    expect(mockReportStatus(mock(held, "no_show"), lk("2026-12-20", "09:00"))).toBeNull();
  });

  it("is Pending from the mock until 3 Sri Lanka days after it", () => {
    expect(mockReportStatus(mock(held), lk("2026-12-01", "10:00"))).toBe("Pending");
    expect(mockReportStatus(mock(held, "scheduled"), lk("2026-12-02", "08:00"))).toBe("Pending");
    expect(mockReportStatus(mock(held), lk("2026-12-04", "23:59"))).toBe("Pending");
  });

  it("is Overdue more than 3 days after the mock", () => {
    expect(mockReportStatus(mock(held), lk("2026-12-05", "00:00"))).toBe("Overdue");
    expect(mockReportStatus(mock(held), lk("2026-12-30", "12:00"))).toBe("Overdue");
  });

  it("counts Sri Lanka days, not UTC days", () => {
    // 23:30 in Colombo on 1 Dec is still 1 Dec there (18:00 UTC).
    const late = lk("2026-12-01", "23:30");
    expect(mockReportStatus(mock(late), lk("2026-12-04", "23:59"))).toBe("Pending");
    expect(mockReportStatus(mock(late), lk("2026-12-05", "00:01"))).toBe("Overdue");
  });
});

describe("assessment status and late flag (FR-11.2)", () => {
  const due = day("2026-12-10");
  const today = day("2026-12-10");

  it("is late only after the due date's Sri Lanka day", () => {
    expect(isLateSubmission(lk("2026-12-10", "23:59"), due)).toBe(false);
    expect(isLateSubmission(lk("2026-12-11", "00:00"), due)).toBe(true);
    expect(isLateSubmission(lk("2027-01-01", "00:00"), null)).toBe(false);
  });

  it("is Marked once any version is marked", () => {
    expect(assessmentStatus(due, [{ markedAt: null }, { markedAt: new Date() }], today)).toBe(
      "Marked",
    );
  });

  it("is Submitted with a version in, even after the due date", () => {
    expect(assessmentStatus(due, [{ markedAt: null }], day("2026-12-20"))).toBe("Submitted");
  });

  it("is Overdue with nothing in after the due date, not on it", () => {
    expect(assessmentStatus(due, [], today)).toBe("Not submitted");
    expect(assessmentStatus(due, [], day("2026-12-11"))).toBe("Overdue");
    expect(assessmentStatus(null, [], day("2027-12-11"))).toBe("Not submitted");
  });
});

describe("mock form (FR-10.3)", () => {
  const base = { date: "2026-12-20", time: "18:30", status: "scheduled" };

  it("reads the date and time as Sri Lanka time", () => {
    const r = mockSchema.parse({ ...base, notify: "on" });
    expect(r.startsAt.toISOString()).toBe("2026-12-20T13:00:00.000Z");
    expect(r.notify).toBe(true);
    expect(r.kind).toBeUndefined();
  });

  it("needs an https Teams link, a valid time and a known status", () => {
    expect(mockSchema.safeParse({ ...base, teamsLink: "http://x.com" }).success).toBe(false);
    expect(
      mockSchema.safeParse({ ...base, teamsLink: "https://teams.microsoft.com/l/x" }).success,
    ).toBe(true);
    expect(mockSchema.safeParse({ ...base, time: "25:00" }).success).toBe(false);
    expect(mockSchema.safeParse({ ...base, status: "maybe" }).success).toBe(false);
  });
});

describe("score sheet (FR-10.7)", () => {
  const scores = {
    technical: "7",
    measurement: "8",
    commercial: "6",
    communication: "9",
    confidence: "5",
  };

  it("takes five whole scores from 1 to 10", () => {
    const r = scoreSchema.parse({ ...scores, verdict: "nearly_ready", published: "on" });
    expect(r.technical).toBe(7);
    expect(r.published).toBe(true);
    expect(r.verdict).toBe("nearly_ready");
  });

  it("refuses scores outside 1 to 10 or with decimals", () => {
    expect(scoreSchema.safeParse({ ...scores, technical: "0" }).success).toBe(false);
    expect(scoreSchema.safeParse({ ...scores, technical: "11" }).success).toBe(false);
    expect(scoreSchema.safeParse({ ...scores, technical: "7.5" }).success).toBe(false);
    expect(scoreSchema.safeParse({ ...scores, verdict: "great" }).success).toBe(false);
  });

  it("leaves the recommendation optional and sharing off by default", () => {
    const r = scoreSchema.parse({ ...scores, verdict: "" });
    expect(r.verdict).toBeUndefined();
    expect(r.published).toBe(false);
  });
});

describe("assessment, mark and submission forms (FR-11.1 to FR-11.3)", () => {
  it("needs a title and total marks from 1 to 1000", () => {
    expect(assessmentSchema.safeParse({ title: "", totalMarks: "100" }).success).toBe(false);
    expect(assessmentSchema.safeParse({ title: "BOQ", totalMarks: "0" }).success).toBe(false);
    const r = assessmentSchema.parse({
      title: "BOQ",
      totalMarks: "100",
      dueDate: "",
      onlineLink: "",
    });
    expect(r.dueDate).toBeUndefined();
    expect(r.onlineLink).toBeUndefined();
  });

  it("takes marks with up to 2 decimals", () => {
    expect(markSchema.safeParse({ mark: "72.5" }).success).toBe(true);
    expect(markSchema.safeParse({ mark: "72.555" }).success).toBe(false);
    expect(markSchema.safeParse({ mark: "-1" }).success).toBe(false);
    expect(markSchema.safeParse({ mark: "abc" }).success).toBe(false);
  });

  it("formats marks without trailing zeros", () => {
    expect(formatMark("72.00")).toBe("72");
    expect(formatMark("72.50")).toBe("72.5");
  });

  it("needs the draft key the files were uploaded under", () => {
    expect(studentSubmissionSchema.safeParse({ draftKey: "nope" }).success).toBe(false);
    expect(
      studentSubmissionSchema.safeParse({ draftKey: "4b0f4a3e-8f5c-4d55-9a3e-0e4d3f2a1b6c" })
        .success,
    ).toBe(true);
  });
});

describe("file rules for mocks and assessments (NFR-1.3)", () => {
  it("keeps interview files (brief, questions) from candidates", () => {
    expect(readAccess("student", "mock_file")).toBe("deny");
    expect(readAccess("admin", "mock_file")).toBe("allow");
  });

  it("lets students read their own reports, materials, papers and submissions only after a record check", () => {
    for (const t of [
      "mock_report",
      "candidate_material",
      "assessment_paper",
      "submission_draft",
      "submission_file",
      "marked_script",
    ])
      expect(readAccess("student", t)).toBe("related");
  });

  it("lets students upload only their own submission drafts", () => {
    expect(canUpload("student", "submission_draft")).toBe(true);
    for (const t of ["submission_file", "marked_script", "mock_report", "assessment_paper"]) {
      expect(canUpload("student", t)).toBe(false);
      expect(canUpload("admin", t)).toBe(true);
    }
  });
});
