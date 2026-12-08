import "server-only";
import { PLAN_LABELS } from "@/lib/courses";
import { formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { splitInstalments, netFee } from "@/server/payments-math";
import { getPolicyDocumentId } from "@/server/services/settings";
import type { RegistrationFormProps } from "./registration-form";

type OpenBatch = {
  id: string;
  code: string;
  startDate: Date | null;
  endDate: Date | null;
  fee: { toString(): string } | null;
  course: {
    name: string;
    type: string;
    currency: string;
    defaultFee: { toString(): string };
    plansAllowed: number[];
    defaultPlan: number;
    mockPrices: unknown;
  };
};

/** Everything the public form needs, computed on the server (amounts never from the browser). */
export async function registrationFormProps(batch: OpenBatch): Promise<RegistrationFormProps> {
  const { course } = batch;
  const fee = (batch.fee ?? course.defaultFee).toString();
  const dates =
    batch.startDate || batch.endDate
      ? [
          batch.startDate && `Starts ${formatDay(batch.startDate)}`,
          batch.endDate && `ends ${formatDay(batch.endDate)}`,
        ]
          .filter(Boolean)
          .join(", ")
      : null;
  const prices = (course.mockPrices ?? {}) as Record<string, string>;
  return {
    kind: course.type === "mock_interview" ? "mock" : "class",
    batchId: batch.id,
    courseName: course.name,
    batchCode: batch.code,
    batchDates: dates,
    currency: course.currency,
    plans: course.plansAllowed.map((plan) => ({
      plan,
      label: PLAN_LABELS[plan]!,
      amounts: splitInstalments(netFee(fee), plan).map((i) =>
        formatMoney(i.amount, course.currency),
      ),
    })),
    defaultPlan: course.defaultPlan,
    mockPrices: Object.entries(prices)
      .map(([count, price]) => ({
        count: Number(count),
        price: formatMoney(price, course.currency),
      }))
      .sort((a, b) => a.count - b.count),
    policyAvailable: !!(await getPolicyDocumentId()),
    turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null,
  };
}
