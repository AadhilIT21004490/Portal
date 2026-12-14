import { ExternalLink } from "lucide-react";
import { ExportButton, StackTable, type StackColumn } from "@/components/kit";
import { Card, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import { currentRates, FOREIGN_CURRENCIES, rateHistory } from "@/server/services/exchange-rates";
import { AddRateButton, RemoveRateButton } from "./rate-controls";

export const metadata = { title: "Exchange rates" };

function colomboToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
}

/** Default rates to LKR, entered by ACL (FR-14.1, O-2). */
export default async function ExchangeRatesPage() {
  await requireAdmin();
  const [current, history] = await Promise.all([currentRates(), rateHistory()]);
  const today = colomboToday();
  type Cur = (typeof current)[number];
  type Hist = (typeof history)[number];

  const currentCols: StackColumn<Cur>[] = [
    {
      key: "currency",
      header: "Currency",
      primary: true,
      cell: (r) => <span className="font-semibold">{r.currency}</span>,
    },
    {
      key: "rate",
      header: "1 unit in LKR",
      align: "right",
      cell: (r) => (r.rate ? r.rate : <span className="text-muted">Not set</span>),
    },
    {
      key: "from",
      header: "Since",
      cell: (r) => (r.effectiveFrom ? formatDate(r.effectiveFrom, "UTC") : "–"),
    },
    {
      key: "check",
      header: "Check",
      cell: (r) => (
        <a
          href={`https://www.google.com/search?q=1+${r.currency}+to+LKR`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          Google <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ),
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) => (
        <AddRateButton currencies={[...FOREIGN_CURRENCIES]} today={today} preset={r.currency} />
      ),
    },
  ];

  const historyCols: StackColumn<Hist>[] = [
    {
      key: "from",
      header: "Effective from",
      primary: true,
      cell: (r) => formatDate(r.effectiveFrom, "UTC"),
    },
    { key: "currency", header: "Currency", cell: (r) => r.currency },
    { key: "rate", header: "Rate to LKR", align: "right", cell: (r) => r.rate },
    { key: "added", header: "Entered", cell: (r) => formatDate(r.createdAt) },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) => <RemoveRateButton id={r.id} label={`${r.currency} ${r.rate}`} />,
    },
  ];

  return (
    <div className="grid gap-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Current default rates</CardTitle>
            <p className="mt-1 max-w-xl text-sm text-muted">
              These pre-fill the rate when a payment in another currency is recorded. Each payment
              saves and locks its own rate, so changing a rate here never changes past payments.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExportButton table="exchange-rates" />
            <AddRateButton currencies={[...FOREIGN_CURRENCIES]} today={today} />
          </div>
        </div>
      </Card>
      <StackTable
        caption="Current default rates"
        columns={currentCols}
        rows={current}
        rowKey={(r) => r.currency}
      />
      <div>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted uppercase">History</h2>
        <StackTable
          caption="Rate history"
          columns={historyCols}
          rows={history}
          rowKey={(r) => r.id}
          emptyText="No rates entered yet."
        />
      </div>
    </div>
  );
}
