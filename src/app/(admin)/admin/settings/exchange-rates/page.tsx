import { ExternalLink } from "lucide-react";
import { ExportButton, StackTable, type StackColumn } from "@/components/kit";
import { Card, CardTitle } from "@/components/ui/card";
import { formatDate, formatDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/guards";
import { MAX_RATE_MOVE_PERCENT, rateMove } from "@/server/exchange-rate-feed";
import {
  currentRates,
  FOREIGN_CURRENCIES,
  heldRates,
  rateHistory,
} from "@/server/services/exchange-rates";
import { getRateSync } from "@/server/services/settings";
import {
  AddRateButton,
  HeldRateButtons,
  RateModeSwitch,
  RemoveRateButton,
  UpdateNowButton,
} from "./rate-controls";

export const metadata = { title: "Exchange rates" };

function colomboToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
}

/** Default rates to LKR, updated daily or entered by ACL (FR-14.1, FR-14.3). */
export default async function ExchangeRatesPage() {
  await requireAdmin();
  const [current, history, held, sync] = await Promise.all([
    currentRates(),
    rateHistory(),
    heldRates(),
    getRateSync(),
  ]);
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
      key: "mode",
      header: "Updates",
      cell: (r) => <RateModeSwitch currency={r.currency} automatic={r.automatic} />,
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
      sort: (r) => r.effectiveFrom,
      primary: true,
      cell: (r) => formatDate(r.effectiveFrom, "UTC"),
    },
    { key: "currency", header: "Currency", cell: (r) => r.currency, sort: (r) => r.currency },
    { key: "rate", header: "Rate to LKR", align: "right", cell: (r) => r.rate },
    {
      key: "source",
      header: "Source",
      cell: (r) => (r.source === "automatic" ? "Automatic" : "Manual"),
    },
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
            <p className="mt-2 max-w-xl text-sm text-muted">
              Automatic currencies update every morning with mid-market rates; a bank&apos;s own
              rate will differ a little.{" "}
              {sync.lastSuccessAt
                ? `Last checked ${formatDateTime(sync.lastSuccessAt)}.`
                : "Not checked yet."}{" "}
              <a
                href="https://www.exchangerate-api.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline"
              >
                Rates By Exchange Rate API
              </a>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ExportButton table="exchange-rates" />
            <UpdateNowButton />
            <AddRateButton currencies={[...FOREIGN_CURRENCIES]} today={today} />
          </div>
        </div>
        {sync.lastError && (
          <p className="mt-4 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger" role="status">
            The last update failed: {sync.lastError}. The last saved rates stay in use.
          </p>
        )}
      </Card>
      {held.length > 0 && (
        <Card>
          <CardTitle>New rates to check</CardTitle>
          <p className="mt-1 text-sm text-muted">
            These moved by more than {MAX_RATE_MOVE_PERCENT}%. The current rate stays in use until
            you accept the new one.
          </p>
          <ul className="mt-3 divide-y divide-line">
            {held.map((h) => {
              const now = current.find((c) => c.currency === h.currency)?.rate;
              return (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="text-sm">
                    <strong>{h.currency}</strong> {now ? `${now} → ` : ""}
                    {h.rate}
                    {now && ` (${rateMove(now, h.rate)})`}
                  </span>
                  <HeldRateButtons id={h.id} currency={h.currency} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <StackTable
        kind="summary"
        caption="Current default rates"
        columns={currentCols}
        rows={current}
        rowKey={(r) => r.currency}
      />
      <div>
        <StackTable
          caption="Rate history"
          title="History"
          columns={historyCols}
          rows={history}
          rowKey={(r) => r.id}
          emptyText="No rates entered yet."
        />
      </div>
    </div>
  );
}
