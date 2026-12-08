import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatMoney, type MoneyInput } from "@/lib/money";
import { BASE_CURRENCY } from "@/lib/currency";

/**
 * Payments overview box (FR-2.2): total fee, paid and outstanding in LKR.
 * `paidPercent` is computed on the server from the same Decimal totals; it only
 * draws the ring and is never used as money.
 */
export function PayRing({
  total,
  paid,
  outstanding,
  paidPercent,
  href = "/admin/payments",
}: {
  total: MoneyInput;
  paid: MoneyInput;
  outstanding: MoneyInput;
  paidPercent: number;
  href?: string;
}) {
  const pct = Math.max(0, Math.min(100, paidPercent));
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Payments overview</h2>
        <Link
          href={href}
          className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          All payments <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="mt-4 flex flex-col items-center gap-5 tab:flex-row">
        <svg
          viewBox="0 0 100 100"
          className="size-32 shrink-0 -rotate-90"
          role="img"
          aria-label={`${pct}% of fees paid`}
        >
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            strokeWidth="12"
            className="stroke-accent-100"
          />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            strokeWidth="12"
            strokeLinecap="round"
            className="stroke-primary"
            strokeDasharray={`${(pct / 100) * c} ${c}`}
          />
          <text
            x="50"
            y="50"
            textAnchor="middle"
            dominantBaseline="central"
            className="rotate-90 fill-ink font-display text-[18px] font-bold"
            style={{ transformOrigin: "50px 50px" }}
          >
            {pct}%
          </text>
        </svg>
        <dl className="grid w-full gap-3 text-sm">
          <Row label="Total fee" value={formatMoney(total, BASE_CURRENCY)} />
          <Row label="Paid" value={formatMoney(paid, BASE_CURRENCY)} dot="bg-primary" />
          <Row
            label="Outstanding"
            value={formatMoney(outstanding, BASE_CURRENCY)}
            dot="bg-accent-200"
          />
        </dl>
      </div>
    </section>
  );
}

function Row({ label, value, dot }: { label: string; value: string; dot?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
      <dt className="flex items-center gap-2 text-muted">
        {dot && <span className={`size-2.5 rounded-full ${dot}`} aria-hidden />}
        {label}
      </dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
