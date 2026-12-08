import Link from "next/link";
import { Paperclip, Upload } from "lucide-react";
import { StatusTag } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/dates";
import { formatMoney, toCents } from "@/lib/money";
import type { PortalData } from "@/server/services/portal";
import { STUDENT_PAYMENT_LABEL, type PortalLinks } from "./links";

/**
 * FR-15.3: Payment 1/2/3 with amount, due date and status, the fee, paid,
 * outstanding and history: the same figures as the admin view.
 */
export function PortalPayments({ data, links }: { data: PortalData; links: PortalLinks }) {
  if (!data.enrolments.length)
    return <p className="text-sm text-muted">You have no enrolments yet.</p>;
  return (
    <div className="grid gap-8">
      {data.enrolments.map((e) => {
        const m = e.money;
        const cur = e.currency;
        const canPay = links.upload && e.status === "active";
        const over = toCents(m.overpaid) > 0n;
        return (
          <section key={e.id} aria-labelledby={`p-${e.id}`} className="grid gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id={`p-${e.id}`} className="text-lg font-semibold text-primary">
                  {e.course.name}
                </h2>
                <p className="text-sm text-muted">{e.batch.code}</p>
              </div>
              {canPay && (
                <Button asChild>
                  <Link href={links.upload!(e.id)}>
                    <Upload /> Pay &amp; upload
                  </Link>
                </Button>
              )}
            </div>

            {m.pendingCount > 0 && (
              <p className="rounded-xl bg-warning-50 px-4 py-2 text-sm text-warning">
                {m.pendingCount} upload{m.pendingCount === 1 ? " is" : "s are"} awaiting ACL&rsquo;s
                check. It counts as paid once confirmed.
              </p>
            )}

            <dl className="grid grid-cols-2 gap-3 text-sm tab:grid-cols-3">
              <Box label="Course fee" value={formatMoney(m.net, cur)} />
              <Box label="Paid" value={formatMoney(m.paid, cur)} tone="text-success" />
              <Box
                label={over ? "Overpaid" : "Outstanding"}
                value={formatMoney(over ? m.overpaid : m.balance, cur)}
                tone={toCents(m.balance) > 0n ? "text-danger" : undefined}
                wide
              />
            </dl>
            {m.discounted && e.discountNote && (
              <p className="text-xs text-muted">Includes a discount: {e.discountNote}</p>
            )}

            <div>
              <h3 className="mb-2 text-sm font-semibold">Your payments</h3>
              <ul className="grid gap-2">
                {m.instalments.map((i) => (
                  <li
                    key={i.number}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{i.label}</p>
                      <p className="text-xs text-muted">
                        {i.dueDate ? `Due ${formatDay(i.dueDate)}` : "Due date to be confirmed"}
                        {toCents(i.paid) > 0n && toCents(i.paid) < toCents(i.amount)
                          ? ` · ${formatMoney(i.paid, cur)} paid`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold tabular-nums">
                        {formatMoney(i.amount, cur)}
                      </span>
                      <StatusTag>{i.status}</StatusTag>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">History</h3>
              {e.payments.length ? (
                <ul className="grid gap-2">
                  {e.payments.map((p) => (
                    <li key={p.id} className="rounded-xl border border-line bg-white px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium tabular-nums">
                            {formatMoney(p.amount, p.currency)}
                          </p>
                          <p className="text-xs text-muted">
                            {formatDay(p.paidOn)}
                            {p.method && ` · ${p.method}`}
                            {p.receiptNo && ` · No. ${p.receiptNo}`}
                          </p>
                        </div>
                        <StatusTag>{STUDENT_PAYMENT_LABEL[p.status]}</StatusTag>
                      </div>
                      {p.status === "rejected" && p.reviewNote && (
                        <p className="mt-2 text-sm text-danger">Reason: {p.reviewNote}</p>
                      )}
                      {p.receipts.length > 0 && (
                        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                          {p.receipts.map((f) => (
                            <li key={f.id}>
                              <a
                                href={`/api/files/${f.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                              >
                                <Paperclip className="size-3.5" aria-hidden /> {f.name}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No payments yet.</p>
              )}
            </div>

            {e.refunds.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">Refunds</h3>
                <ul className="grid gap-2">
                  {e.refunds.map((r) => (
                    <li
                      key={r.id}
                      className="rounded-xl border border-line bg-white px-4 py-3 text-sm"
                    >
                      <span className="font-medium">{formatMoney(r.amount, r.currency)}</span>
                      <span className="text-muted">
                        {" "}
                        · {formatDay(r.refundedOn)} · {r.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Box({
  label,
  value,
  tone,
  wide,
}: {
  label: string;
  value: string;
  tone?: string;
  wide?: boolean;
}) {
  return (
    <div
      className={`rounded-xl bg-white px-3 py-2 ring-1 ring-line ${wide ? "col-span-2 tab:col-span-1" : ""}`}
    >
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`font-semibold tabular-nums ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}
