import { describe, expect, it } from "vitest";
import { enrolmentMoney } from "@/server/enrolment-money";
import { balanceOf, netPaid } from "@/server/payments-math";
import { paymentReminderText } from "@/server/reminder-text";
import { daysUntil, reminderFor } from "@/server/status";
import {
  dueDateSchema,
  feeSchema,
  paymentFormSchema,
  rateOverrideSchema,
  refundFormSchema,
  rejectFormSchema,
} from "@/server/validation/payments";

const day = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const today = day("2026-12-10");

describe("the balance due date (O-5)", () => {
  it("is optional and clears when blank", () => {
    expect(dueDateSchema.parse({ dueDate: "" }).dueDate).toBeNull();
    expect(dueDateSchema.parse({ dueDate: "2027-01-05" }).dueDate).toEqual(day("2027-01-05"));
    expect(dueDateSchema.safeParse({ dueDate: "05/01/2027x" }).success).toBe(false);
  });
});

describe("paid, refunds and balance (FR-4.5, FR-7.4, FR-7.7)", () => {
  it("refunds are deducted from paid", () => {
    expect(netPaid("50000.00", "5000.00")).toBe("45000.00");
  });
  it("balance never goes below zero; the excess is overpaid", () => {
    expect(balanceOf("90000", "40000")).toEqual({ balance: "50000.00", overpaid: "0.00" });
    expect(balanceOf("90000", "90500")).toEqual({ balance: "0.00", overpaid: "500.00" });
  });

  const enrolment = {
    fee: "90000.00",
    discountAmount: "0.00",
    instalments: [{ dueDate: day("2027-01-01") }],
  };

  it("only the paid figure it is given counts: pending uploads are never in it", () => {
    const m = enrolmentMoney(enrolment, { paid: "0.00", pendingCount: 1 }, today);
    expect(m.paid).toBe("0.00");
    expect(m.balance).toBe("90000.00");
    expect(m.pendingCount).toBe(1);
    expect(m).toMatchObject({ dueDate: day("2027-01-01"), status: "Due" });
  });

  it("any amount can be paid: the rest is the balance, Part paid until the due date", () => {
    const m = enrolmentMoney(enrolment, { paid: "12345.67" }, today);
    expect(m).toMatchObject({ balance: "77654.33", status: "Part paid" });
    const late = enrolmentMoney(enrolment, { paid: "12345.67" }, day("2027-01-02"));
    expect(late.status).toBe("Overdue");
    expect(enrolmentMoney(enrolment, { paid: "90000" }, day("2027-02-01")).status).toBe("Paid");
  });

  it("with no due date the balance is never overdue", () => {
    const m = enrolmentMoney({ ...enrolment, instalments: [] }, { paid: "0" }, day("2030-01-01"));
    expect(m).toMatchObject({ dueDate: null, status: "Due" });
  });

  it("a refund reopens the balance", () => {
    const m = enrolmentMoney(
      enrolment,
      { paid: netPaid("45000", "10000"), refunded: "10000.00" },
      today,
    );
    expect(m.paid).toBe("35000.00");
    expect(m).toMatchObject({ balance: "55000.00", status: "Part paid" });
    expect(m.refunded).toBe("10000.00");
  });

  it("a discount lowers the net fee and is flagged", () => {
    const m = enrolmentMoney(
      { ...enrolment, discountAmount: "5000.00", instalments: [] },
      { paid: "0.00" },
      today,
    );
    expect(m.net).toBe("85000.00");
    expect(m.discounted).toBe(true);
  });
});

describe("nightly reminders (FR-17.2)", () => {
  const base = { amount: "100", paid: "0", dueSoonSentAt: null, overdueSentAt: null };
  it("counts whole days in Sri Lanka dates", () => {
    expect(daysUntil(day("2026-12-13"), today)).toBe(3);
    expect(daysUntil(day("2026-12-09"), today)).toBe(-1);
  });
  it("sends due-soon within 3 days, once", () => {
    expect(reminderFor({ ...base, dueDate: day("2026-12-13") }, today)).toBe("due_soon");
    expect(reminderFor({ ...base, dueDate: day("2026-12-10") }, today)).toBe("due_soon");
    expect(reminderFor({ ...base, dueDate: day("2026-12-14") }, today)).toBeNull();
    expect(
      reminderFor({ ...base, dueDate: day("2026-12-12"), dueSoonSentAt: new Date() }, today),
    ).toBeNull();
  });
  it("sends overdue once the date has passed, once", () => {
    expect(reminderFor({ ...base, dueDate: day("2026-12-09") }, today)).toBe("overdue");
    expect(
      reminderFor({ ...base, dueDate: day("2026-12-01"), overdueSentAt: new Date() }, today),
    ).toBeNull();
  });
  it("sends nothing for a paid fee or one without a due date", () => {
    expect(reminderFor({ ...base, paid: "100", dueDate: day("2026-12-09") }, today)).toBeNull();
    expect(reminderFor({ ...base, dueDate: null }, today)).toBeNull();
  });
});

describe("payment forms (FR-7.2, FR-7.3, NFR-5.2)", () => {
  const ok = {
    amount: "300",
    currency: "SAR",
    rateToLkr: "81.25",
    paidOn: "2026-12-01",
    method: "Bank transfer",
  };
  it("accepts a SAR payment with its rate", () => {
    const r = paymentFormSchema.safeParse(ok);
    expect(r.success && r.data.amount).toBe("300.00");
    expect(r.success && r.data.rateToLkr).toBe("81.25");
  });
  it("needs a rate for non-LKR money, not for LKR", () => {
    expect(paymentFormSchema.safeParse({ ...ok, rateToLkr: "" }).success).toBe(false);
    expect(paymentFormSchema.safeParse({ ...ok, currency: "LKR", rateToLkr: "" }).success).toBe(
      true,
    );
  });
  it("refuses zero amounts, bad rates and future dates", () => {
    expect(paymentFormSchema.safeParse({ ...ok, amount: "0" }).success).toBe(false);
    expect(paymentFormSchema.safeParse({ ...ok, rateToLkr: "0" }).success).toBe(false);
    expect(paymentFormSchema.safeParse({ ...ok, rateToLkr: "81.1234567" }).success).toBe(false);
    expect(paymentFormSchema.safeParse({ ...ok, paidOn: "2099-01-01" }).success).toBe(false);
  });
  it("reads thousands separators in amounts and rates", () => {
    const r = paymentFormSchema.safeParse({ ...ok, amount: "1,250.50", rateToLkr: "1,081.5" });
    expect(r.success && [r.data.amount, r.data.rateToLkr]).toEqual(["1250.50", "1081.5"]);
  });
  it("refunds need a reason; withdraw is optional", () => {
    const base = { amount: "100", currency: "LKR", refundedOn: "2026-12-01" };
    expect(refundFormSchema.safeParse(base).success).toBe(false);
    const r = refundFormSchema.safeParse({ ...base, reason: "Left the course" });
    expect(r.success && r.data.withdraw).toBe(false);
  });
  it("rate overrides and rejections need a reason", () => {
    expect(rateOverrideSchema.safeParse({ rateToLkr: "80" }).success).toBe(false);
    expect(rateOverrideSchema.safeParse({ rateToLkr: "80", reason: "Typo in rate" }).success).toBe(
      true,
    );
    expect(rejectFormSchema.safeParse({ note: "" }).success).toBe(false);
  });
  it("a discount cannot exceed the fee", () => {
    expect(feeSchema.safeParse({ fee: "1000", discountAmount: "1500" }).success).toBe(false);
    const r = feeSchema.safeParse({ fee: "1000", discountAmount: "" });
    expect(r.success && r.data.discountAmount).toBe("0.00");
  });
});

describe("WhatsApp payment reminder (FR-18.2)", () => {
  const r = {
    name: "Nimal Perera",
    course: "QS Practice",
    batch: "B12",
    currency: "LKR",
    balance: "45000.00",
    dueDate: day("2026-12-01"),
    status: "Overdue",
  };
  it("names the overdue balance and its date", () => {
    expect(paymentReminderText(r)).toContain(
      "Your balance of LKR 45,000.00 was due on 01 Dec 2026 and is now overdue",
    );
  });
  it("otherwise says when it is due", () => {
    const due = { ...r, status: "Part paid", dueDate: day("2027-01-05") };
    expect(paymentReminderText(due)).toContain("balance of LKR 45,000.00 is due on 05 Jan 2027");
  });
  it("without a due date, just the balance", () => {
    expect(paymentReminderText({ ...r, status: "Due", dueDate: null })).toContain(
      "your balance of LKR 45,000.00 is due. Thank you!",
    );
  });
  it("just says hello when nothing is owed", () => {
    expect(paymentReminderText({ ...r, balance: "0.00" })).toBe(
      "Hi Nimal, this is ACL Academy about QS Practice (B12).",
    );
  });
});
