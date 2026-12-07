import { describe, expect, it } from "vitest";
import { checkFiles, extensionOf, formatBytes } from "@/lib/files";

const MB = 1024 * 1024;

describe("file checks (FR-5.2, NFR-2.3, O-7)", () => {
  it("reads extensions case-insensitively", () => {
    expect(extensionOf("Slides.PPTX")).toBe("pptx");
    expect(extensionOf("noext")).toBe("");
  });

  it("rejects disallowed types and oversize files", () => {
    const r = checkFiles(
      [
        { name: "a.pdf", size: MB },
        { name: "b.exe", size: 10 },
        { name: "c.pdf", size: 26 * MB },
      ],
      "material",
    );
    expect(r.accepted.map((f) => f.name)).toEqual(["a.pdf"]);
    expect(r.rejected.map((x) => x.reason)).toEqual([
      "File type not allowed",
      "Larger than 25.0 MB",
    ]);
  });

  it("applies the 10 MB receipt limit and receipt types", () => {
    const r = checkFiles(
      [
        { name: "r.png", size: 9 * MB },
        { name: "r.docx", size: 1 },
        { name: "r.pdf", size: 11 * MB },
      ],
      "receipt",
    );
    expect(r.accepted).toHaveLength(1);
    expect(r.rejected).toHaveLength(2);
  });

  it("caps a slot at 10 files including existing ones", () => {
    const files = Array.from({ length: 5 }, (_, i) => ({ name: `f${i}.pdf`, size: 1 }));
    const r = checkFiles(files, "material", 7);
    expect(r.accepted).toHaveLength(3);
    expect(r.rejected).toHaveLength(2);
  });

  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(3 * MB)).toBe("3.0 MB");
  });
});
