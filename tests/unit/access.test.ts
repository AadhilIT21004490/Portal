import { describe, expect, it } from "vitest";
import {
  decideAdmin,
  decideOwnStudent,
  decideStudent,
  sessionIsValid,
  type SessionUserState,
} from "@/server/auth/access";

const admin: SessionUserState = {
  id: "admin-1",
  role: "admin",
  active: true,
  archivedAt: null,
  sessionVersion: 2,
  totpEnabledAt: new Date(),
};
const studentA: SessionUserState = { ...admin, id: "stu-a", role: "student", totpEnabledAt: null };
const studentB: SessionUserState = { ...studentA, id: "stu-b" };

describe("access control (FR-1.3, NFR-1.3)", () => {
  it("invalidates sessions for deactivated, archived or revoked users", () => {
    expect(sessionIsValid(admin, 2)).toBe(true);
    expect(sessionIsValid(admin, 1)).toBe(false);
    expect(sessionIsValid(admin, undefined)).toBe(false);
    expect(sessionIsValid({ ...admin, active: false }, 2)).toBe(false);
    expect(sessionIsValid({ ...admin, archivedAt: new Date() }, 2)).toBe(false);
    expect(sessionIsValid(null, 2)).toBe(false);
  });

  it("lets only admins with 2FA into admin areas", () => {
    expect(decideAdmin(admin)).toBe("allow");
    expect(decideAdmin({ ...admin, totpEnabledAt: null })).toBe("needs_2fa");
    expect(decideAdmin({ ...admin, totpEnabledAt: null }, { allowWithout2fa: true })).toBe("allow");
    expect(decideAdmin(studentA)).toBe("forbidden");
    expect(decideAdmin(null)).toBe("signed_out");
  });

  it("keeps students to their own records", () => {
    expect(decideStudent(studentA)).toBe("allow");
    expect(decideOwnStudent(studentA, "stu-a")).toBe("allow");
    expect(decideOwnStudent(studentA, "stu-b")).toBe("forbidden");
    expect(decideOwnStudent(studentB, "stu-a")).toBe("forbidden");
    expect(decideOwnStudent(studentA, null)).toBe("forbidden");
  });

  it("does not let admins through student-owned routes", () => {
    expect(decideStudent(admin)).toBe("forbidden");
    expect(decideOwnStudent(admin, "admin-1")).toBe("forbidden");
  });
});
