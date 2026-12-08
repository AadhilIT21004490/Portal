import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatMoney, toCents, type MoneyInput } from "@/lib/money";
import { BASE_CURRENCY } from "@/lib/currency";

/** Dashboard finance summary for one year (FR-2.3). All figures in LKR. */
export function FinanceBox({
  year,
  income,
  expenses,
  profitBeforeTax,
  tax,
  profitAfterTax,
  href = "/admin/finance",
}: {
  year: number;
  income: MoneyInput;
  expenses: MoneyInput;
  profitBeforeTax: MoneyInput;
  /** Null until the tax rate is set in Settings (O-1). */
  tax: MoneyInput | null;
  profitAfterTax: MoneyInput;
  href?: string;
}) {
  const rows: { label: string; value: MoneyInput | null; strong?: boolean }[] = [
    { label: "Income", value: income },
    { label: "Expenses", value: expenses },
    { label: "Profit before tax", value: profitBeforeTax, strong: true },
    { label: "Estimated tax", value: tax },
    { label: "Profit after tax", value: profitAfterTax, strong: true },
  ];
  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-label={`Finance ${year}`}>
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Finance {year}</h2>
        <Link
          href={href}
          className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Finance <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <dl className="mt-4 grid gap-2 text-sm">
        {rows.map((r) => (
          <div
            key={r.label}
            className={cn(
              "flex justify-between gap-3",
              r.strong && "border-t border-line pt-2 font-semibold",
            )}
          >
            <dt className={r.strong ? "text-ink" : "text-muted"}>{r.label}</dt>
            <dd
              className={cn(
                "tabular-nums",
                r.strong && r.value !== null && toCents(r.value) < 0n && "text-danger",
              )}
            >
              {r.value === null ? (
                <Link href="/admin/settings" className="text-primary hover:underline">
                  Set the tax rate
                </Link>
              ) : (
                formatMoney(r.value, BASE_CURRENCY)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
