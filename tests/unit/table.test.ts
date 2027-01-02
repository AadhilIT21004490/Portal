import { createElement as h } from "react";
import { describe, expect, it } from "vitest";
import { compareValues, pageWindow, readQuery, readSort, textOf } from "@/lib/table";

describe("page numbers", () => {
  it("shows the ends and the neighbours, with gaps", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(1, 9)).toEqual([1, 2, null, 9]);
    expect(pageWindow(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
    expect(pageWindow(9, 9)).toEqual([1, null, 8, 9]);
  });
  it("never hides a single page behind a gap", () => {
    expect(pageWindow(4, 9)).toEqual([1, 2, 3, 4, 5, null, 9]);
    expect(pageWindow(6, 9)).toEqual([1, null, 5, 6, 7, 8, 9]);
  });
});

describe("sorting", () => {
  it("orders text, money and dates, blanks last both ways", () => {
    const by = (dir: 1 | -1) => (a: never, b: never) => compareValues(a, b, dir);
    expect((["b", null, "A"] as never[]).sort(by(1))).toEqual(["A", "b", null]);
    expect((["b", null, "A"] as never[]).sort(by(-1))).toEqual(["b", "A", null]);
    expect(([5n, -1n, 20n] as never[]).sort(by(-1))).toEqual([20n, 5n, -1n]);
    const [d1, d2] = [new Date("2026-01-01"), new Date("2027-01-01")];
    expect(([d2, d1] as never[]).sort(by(1))).toEqual([d1, d2]);
  });
  it("accepts only the sorts a list offers", () => {
    expect(readSort("students", "newest", "name")).toBe("newest");
    expect(readSort("students", "high", "name")).toBe("name");
    expect(readSort("money", undefined, "newest")).toBe("newest");
  });
});

describe("searching", () => {
  it("reads the words of a rendered cell", () => {
    const cell = h("span", null, h("a", { href: "/x" }, "Kamal"), " ", false, [
      1,
      h("b", null, "due"),
    ]);
    expect(textOf(cell)).toBe("Kamal 1due");
    expect(textOf(h("i", { phone: "+94 77" } as never))).toBe("+94 77");
    expect(textOf(null)).toBe("");
  });
  it("trims and caps the search text", () => {
    expect(readQuery("  a ")).toBe("a");
    expect(readQuery("x".repeat(300))).toHaveLength(100);
    expect(readQuery(undefined)).toBe("");
  });
});
