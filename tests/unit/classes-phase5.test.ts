import { describe, expect, it } from "vitest";
import { colomboDateTime, colomboInputs } from "@/lib/dates";
import { classLabel, classSlots, groupByMonth, scheduleDates } from "@/server/class-schedule";
import { classStatus } from "@/server/status";
import {
  classDetailsSchema,
  classScheduleSchema,
  noticeEditSchema,
  noticeSchema,
} from "@/server/validation/classes";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const C = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("Sri Lanka wall clock (NFR-5.4)", () => {
  it("turns a Colombo date and time into UTC (UTC+05:30)", () => {
    expect(colomboDateTime("2026-12-08", "18:30")?.toISOString()).toBe("2026-12-08T13:00:00.000Z");
    expect(colomboDateTime("2026-12-08", "03:00")?.toISOString()).toBe("2026-12-07T21:30:00.000Z");
  });
  it("refuses bad input", () => {
    expect(colomboDateTime("2026-02-30", "10:00")).toBeNull();
    expect(colomboDateTime("2026-12-08", "24:00")).toBeNull();
    expect(colomboDateTime("", "10:00")).toBeNull();
  });
  it("round-trips to form inputs", () => {
    expect(colomboInputs(new Date("2026-12-07T21:30:00Z"))).toEqual({
      date: "2026-12-08",
      time: "03:00",
    });
    expect(colomboInputs(null)).toEqual({ date: "", time: "" });
  });
});

describe("class status (FR-5.1)", () => {
  const now = new Date("2026-12-08T10:00:00Z"); // 15:30 in Colombo
  it("is today on the Colombo calendar day, whatever the hour", () => {
    expect(classStatus(new Date("2026-12-07T19:00:00Z"), now)).toBe("today"); // 00:30 on the 8th
    expect(classStatus(new Date("2026-12-08T17:00:00Z"), now)).toBe("today"); // 22:30 on the 8th
  });
  it("is done on earlier days and upcoming on later ones or with no date", () => {
    expect(classStatus(new Date("2026-12-07T18:00:00Z"), now)).toBe("done"); // 23:30 on the 7th
    expect(classStatus(new Date("2026-12-08T19:00:00Z"), now)).toBe("upcoming"); // 00:30 on the 9th
    expect(classStatus(null, now)).toBe("upcoming");
  });
});

describe("schedule from the batch (FR-5.1)", () => {
  const batch = {
    startDate: day("2026-12-07"), // a Monday
    classDays: ["Tue", "Sat"],
    classStartTime: "18:30",
    classEndTime: "20:30",
  };
  it("dates classes on the class days from the start date, in Colombo time", () => {
    const d = scheduleDates(batch, 3);
    expect(d.map((x) => x.startsAt.toISOString())).toEqual([
      "2026-12-08T13:00:00.000Z",
      "2026-12-12T13:00:00.000Z",
      "2026-12-15T13:00:00.000Z",
    ]);
    expect(d[0]!.endsAt?.toISOString()).toBe("2026-12-08T15:00:00.000Z");
  });
  it("includes the start date when it is a class day", () => {
    const d = scheduleDates({ ...batch, classDays: ["Mon"] }, 2);
    expect(d[0]!.startsAt.toISOString()).toBe("2026-12-07T13:00:00.000Z");
    expect(d[1]!.startsAt.toISOString()).toBe("2026-12-14T13:00:00.000Z");
  });
  it("leaves classes undated without a start date, days or time", () => {
    expect(scheduleDates({ ...batch, startDate: null }, 3)).toEqual([]);
    expect(scheduleDates({ ...batch, classDays: [] }, 3)).toEqual([]);
    expect(scheduleDates({ ...batch, classStartTime: null }, 3)).toEqual([]);
  });
  it("drops an end time that is not after the start", () => {
    expect(scheduleDates({ ...batch, classEndTime: "18:00" }, 1)[0]!.endsAt).toBeNull();
  });
});

describe("calendar slots and months (FR-5.1, FR-5.3)", () => {
  const cls = (number: number, startsAt: string | null) => ({
    number,
    startsAt: startsAt ? new Date(startsAt) : null,
  });
  it("labels classes with two digits", () => {
    expect(classLabel(3)).toBe("Class 03");
    expect(classLabel(12)).toBe("Class 12");
  });
  it("shows empty slots up to the total, or the highest class number", () => {
    const slots = classSlots([cls(2, null)], 4);
    expect(slots.map((s) => [s.number, !!s.cls])).toEqual([
      [1, false],
      [2, true],
      [3, false],
      [4, false],
    ]);
    expect(classSlots([cls(6, null)], 4)).toHaveLength(6);
    expect(classSlots([], null)).toEqual([]);
  });
  it("groups dated classes by Colombo month in date order, then the undated", () => {
    const slots = classSlots(
      [
        cls(1, "2026-12-08T13:00:00Z"),
        cls(2, "2027-01-05T13:00:00Z"),
        cls(3, "2026-12-31T19:00:00Z"), // 00:30 on 1 Jan in Colombo
        cls(4, "2026-12-20T13:00:00Z"),
      ],
      5,
    );
    const groups = groupByMonth(slots);
    expect(groups.map((g) => [g.month, g.slots.map((s) => s.number)])).toEqual([
      ["Dec 2026", [1, 4]],
      ["Jan 2027", [3, 2]],
      ["Date not set", [5]],
    ]);
  });
});

describe("class forms (FR-5.4 to FR-5.6)", () => {
  it("reads a schedule in Sri Lanka time", () => {
    const r = classScheduleSchema.parse({
      date: "2026-12-10",
      start: "18:30",
      end: "20:00",
      notify: "on",
    });
    expect(r.startsAt.toISOString()).toBe("2026-12-10T13:00:00.000Z");
    expect(r.endsAt?.toISOString()).toBe("2026-12-10T14:30:00.000Z");
    expect(r.notify).toBe(true);
    expect(classScheduleSchema.parse({ date: "2026-12-10", start: "18:30" }).notify).toBe(false);
  });
  it("refuses an end before the start or a bad date", () => {
    expect(
      classScheduleSchema.safeParse({ date: "2026-12-10", start: "18:30", end: "18:00" }).success,
    ).toBe(false);
    expect(classScheduleSchema.safeParse({ date: "10/12/2026", start: "18:30" }).success).toBe(
      false,
    );
  });
  it("takes https meeting and extra links only", () => {
    const r = classDetailsSchema.parse({
      topic: " BOQ ",
      meetingLink: "https://teams.microsoft.com/l/meetup-join/x",
      links: "https://a.example\n\n  https://b.example  ",
      allBatches: "on",
    });
    expect(r).toMatchObject({
      topic: "BOQ",
      links: ["https://a.example", "https://b.example"],
      allBatches: true,
    });
    expect(
      classDetailsSchema.safeParse({ meetingLink: "javascript:alert(1)", links: "" }).success,
    ).toBe(false);
    expect(classDetailsSchema.safeParse({ links: "http://plain.example" }).success).toBe(false);
    expect(classDetailsSchema.parse({ meetingLink: "", links: "" }).meetingLink).toBeUndefined();
  });
});

describe("notice form (FR-9.1, FR-9.2)", () => {
  const base = { title: "Holiday", body: "No class on Friday." };
  it("targets everyone with no course or batch", () => {
    expect(noticeSchema.parse({ ...base, audience: "all", courseId: C, batchId: B })).toMatchObject(
      {
        audience: "all",
        courseId: null,
        batchId: null,
        email: false,
      },
    );
  });
  it("needs the course, and the batch for a batch notice", () => {
    expect(noticeSchema.safeParse({ ...base, audience: "course" }).success).toBe(false);
    expect(noticeSchema.safeParse({ ...base, audience: "batch", courseId: C }).success).toBe(false);
    expect(
      noticeSchema.parse({ ...base, audience: "course", courseId: C, batchId: B }),
    ).toMatchObject({
      courseId: C,
      batchId: null,
    });
    expect(
      noticeSchema.parse({ ...base, audience: "batch", courseId: C, batchId: B, email: "on" }),
    ).toMatchObject({
      batchId: B,
      email: true,
    });
  });
  it("needs a title and a body", () => {
    expect(noticeSchema.safeParse({ audience: "all", title: " ", body: "x" }).success).toBe(false);
    expect(noticeEditSchema.safeParse({ title: "x", body: "" }).success).toBe(false);
  });
});
