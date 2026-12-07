import { describe, expect, it } from "vitest";
import { workspaceSections } from "@/lib/courses";
import { parseBatchForm, parseCourseForm, parseTopicLines } from "@/server/validation/courses";

function form(entries: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries))
    for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
}

const classCourse = {
  name: "QS Practice",
  code: "qsp",
  kind: "class",
  currency: "LKR",
  defaultFee: "50,000",
  plansAllowed: ["1", "2", "3"],
  defaultPlan: "2",
  colour: "navy",
};

describe("course form (FR-2.5)", () => {
  it("normalises a class course", () => {
    const r = parseCourseForm(form(classCourse));
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      code: "QSP",
      type: "standard",
      grouping: "batch",
      defaultFee: "50000.00",
      plansAllowed: [1, 2, 3],
      defaultPlan: 2,
      hasAssessments: false,
      moduleNames: [],
      mockPrices: null,
    });
  });

  it("needs at least one plan, and the default must be allowed", () => {
    expect(parseCourseForm(form({ ...classCourse, plansAllowed: [] })).success).toBe(false);
    const r = parseCourseForm(form({ ...classCourse, plansAllowed: ["1"], defaultPlan: "3" }));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(["defaultPlan"]);
  });

  it("refuses bad codes, fees and colours", () => {
    expect(parseCourseForm(form({ ...classCourse, code: "QS P!" })).success).toBe(false);
    expect(parseCourseForm(form({ ...classCourse, defaultFee: "-5" })).success).toBe(false);
    expect(parseCourseForm(form({ ...classCourse, defaultFee: "1.234" })).success).toBe(false);
    expect(parseCourseForm(form({ ...classCourse, colour: "#1B6E80" })).success).toBe(false);
    expect(parseCourseForm(form({ ...classCourse, currency: "EUR" })).success).toBe(false);
  });

  it("requires six module names when assessments are on (FR-11.1)", () => {
    const base = { ...classCourse, hasAssessments: "on" };
    expect(parseCourseForm(form(base)).success).toBe(false);
    const names = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`module${n}`, `M${n}`]));
    const r = parseCourseForm(form({ ...base, ...names }));
    expect(r.data?.moduleNames).toEqual(["M1", "M2", "M3", "M4", "M5", "M6"]);
  });

  it("builds mock package prices and forces full payment", () => {
    const r = parseCourseForm(
      form({
        name: "Mock Interview Program",
        code: "MIP",
        kind: "mock",
        currency: "SAR",
        colour: "ember",
        mockPrice1: "300",
        mockPrice2: "550",
        mockPrice3: "750.5",
        hasAssessments: "on",
      }),
    );
    expect(r.data).toMatchObject({
      type: "mock_interview",
      grouping: "session",
      mockPrices: { "1": "300.00", "2": "550.00", "3": "750.50" },
      defaultFee: "300.00",
      plansAllowed: [1],
      defaultPlan: 1,
      hasAssessments: false,
      moduleNames: [],
    });
  });

  it("needs all three mock prices", () => {
    const r = parseCourseForm(
      form({
        name: "MIP",
        code: "MIP",
        kind: "mock",
        currency: "SAR",
        colour: "ember",
        mockPrice1: "300",
      }),
    );
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["mockPrice2", "mockPrice3"]);
  });
});

describe("batch form (FR-3.3)", () => {
  const batch = {
    code: " B12 ",
    status: "running",
    startDate: "2026-09-05",
    endDate: "2027-01-30",
    totalClasses: "20",
    classDays: ["Sun", "Sat"],
    classStartTime: "18:30",
    classEndTime: "20:30",
    fee: "LKR 50,000.00",
    defaultPlan: "2",
    whatsappGroupUrl: "https://chat.whatsapp.com/AbC123",
  };

  it("normalises a batch", () => {
    const r = parseBatchForm(form(batch), "batch");
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      code: "B12",
      status: "running",
      totalClasses: 20,
      classDays: ["Sat", "Sun"],
      fee: "50000.00",
      defaultPlan: 2,
    });
    expect(r.data?.startDate?.toISOString()).toBe("2026-09-05T00:00:00.000Z");
  });

  it("refuses end before start, times out of order and bad days", () => {
    expect(parseBatchForm(form({ ...batch, endDate: "2026-09-01" }), "batch").success).toBe(false);
    expect(parseBatchForm(form({ ...batch, classEndTime: "18:00" }), "batch").success).toBe(false);
    expect(parseBatchForm(form({ ...batch, classDays: ["Funday"] }), "batch").success).toBe(false);
    expect(parseBatchForm(form({ ...batch, startDate: "2026-02-30" }), "batch").success).toBe(
      false,
    );
  });

  it("only accepts https WhatsApp invite links", () => {
    for (const url of [
      "http://chat.whatsapp.com/x",
      "https://evil.example/x",
      "javascript:alert(1)",
    ])
      expect(parseBatchForm(form({ ...batch, whatsappGroupUrl: url }), "batch").success).toBe(
        false,
      );
    expect(
      parseBatchForm(form({ ...batch, whatsappGroupUrl: "" }), "batch").data?.whatsappGroupUrl,
    ).toBeNull();
  });

  it("ignores class fields for sessions", () => {
    const r = parseBatchForm(form({ ...batch, code: "Nov 2026 APC", fee: "nonsense" }), "session");
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      fee: null,
      defaultPlan: null,
      classDays: [],
      totalClasses: null,
    });
  });
});

describe("syllabus topic list (FR-3.4)", () => {
  it("numbers lines on and strips pasted numbering", () => {
    expect(parseTopicLines("1. Intro\n\n Class 2 - Measurement \n3) BOQ", 5)).toEqual([
      { number: 5, topic: "Intro" },
      { number: 6, topic: "Measurement" },
      { number: 7, topic: "BOQ" },
    ]);
  });
});

describe("workspace sections", () => {
  it("shows Assessments only for courses with modules, and session sections for mocks", () => {
    const slugs = (g: "batch" | "session", a: boolean) =>
      workspaceSections(g, a).map((s) => s.slug);
    expect(slugs("batch", false)).not.toContain("assessments");
    expect(slugs("batch", true)).toContain("assessments");
    expect(slugs("session", false)).toEqual([
      "candidates",
      "schedule",
      "reports",
      "payments",
      "notices",
      "settings",
    ]);
  });
});
