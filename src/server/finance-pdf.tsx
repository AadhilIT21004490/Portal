import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { MONTHS, formatDateTime } from "@/lib/dates";
import { formatAmount } from "@/lib/money";
import type { FinanceFigures } from "@/server/finance-math";
import type { FinanceReport } from "@/server/services/finance";

/** FR-8.4, NFR-7.2: the finance report as a PDF (A4). Amounts in LKR. */

const NAVY = "#0F3590";
const s = StyleSheet.create({
  page: { padding: 32, fontSize: 9, fontFamily: "Helvetica", color: "#1c1917" },
  h1: { fontSize: 16, fontFamily: "Helvetica-Bold", color: NAVY },
  sub: { marginTop: 2, color: "#57534e" },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", color: NAVY, marginTop: 16, marginBottom: 4 },
  row: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#d6d3d1",
    paddingVertical: 3,
  },
  head: { fontFamily: "Helvetica-Bold", backgroundColor: "#eef2fb" },
  bold: { fontFamily: "Helvetica-Bold" },
  label: { flex: 2.2, paddingRight: 4 },
  num: { flex: 1, textAlign: "right", paddingLeft: 4 },
  note: { marginTop: 12, color: "#57534e", fontSize: 8 },
});

function Table({
  header,
  rows,
  boldLast,
}: {
  header: string[];
  rows: string[][];
  boldLast?: boolean;
}) {
  return (
    <View>
      <View style={[s.row, s.head]}>
        {header.map((h, i) => (
          <Text key={h} style={i === 0 ? s.label : s.num}>
            {h}
          </Text>
        ))}
      </View>
      {rows.map((r, ri) => (
        <View
          key={ri}
          style={boldLast && ri === rows.length - 1 ? [s.row, s.bold] : s.row}
          wrap={false}
        >
          {r.map((c, i) => (
            <Text key={i} style={i === 0 ? s.label : s.num}>
              {c}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const tax = (f: FinanceFigures) => (f.tax === null ? "Not set" : formatAmount(f.tax));

export function periodLabel(r: { year: number; month: number | null }) {
  return r.month ? `${MONTHS[r.month - 1]} ${r.year}` : `${r.year}`;
}

function FinancePdf({ r }: { r: FinanceReport }) {
  const t = r.totals;
  return (
    <Document title={`ACL Academy finance ${periodLabel(r)}`} author="ACL Academy Portal">
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>ACL Academy · Finance report</Text>
        <Text style={s.sub}>
          {periodLabel(r)} · amounts in LKR at each payment&apos;s locked rate · printed{" "}
          {formatDateTime(new Date())}
        </Text>

        <Text style={s.h2}>Summary</Text>
        <Table
          header={["", "LKR"]}
          rows={[
            ["Payments received (confirmed)", formatAmount(t.received)],
            ["Less refunds", formatAmount(t.refunded)],
            ["Income", formatAmount(t.income)],
            ["Expenses", formatAmount(t.expenses)],
            ["Profit before tax", formatAmount(t.profit)],
            [
              `Estimated tax (${r.taxPercent === null ? "rate not set" : `${r.taxPercent}%`})`,
              tax(t),
            ],
            ["Profit after tax", formatAmount(t.afterTax)],
          ]}
          boldLast
        />

        <Text style={s.h2}>By month, {r.year}</Text>
        <Table
          header={["Month", "Income", "Expenses", "Profit", "Tax", "After tax"]}
          rows={r.months.map((m) => [
            MONTHS[m.month - 1]!,
            formatAmount(m.income),
            formatAmount(m.expenses),
            formatAmount(m.profit),
            tax(m),
            formatAmount(m.afterTax),
          ])}
        />

        <Text style={s.h2}>Expenses by category, {periodLabel(r)}</Text>
        {r.byCategory.length ? (
          <Table
            header={["Category", "LKR"]}
            rows={[
              ...r.byCategory.map((c) => [c.category, formatAmount(c.amount)]),
              ["Total", formatAmount(t.expenses)],
            ]}
            boldLast
          />
        ) : (
          <Text>No expenses.</Text>
        )}

        <Text style={s.h2}>Profit by course, {periodLabel(r)}</Text>
        <Table
          header={["Course", "Income", "Expenses", "Profit"]}
          rows={r.byCourse.map((c) => [
            c.code ? `${c.name} (${c.code})` : c.name,
            formatAmount(c.income),
            formatAmount(c.expenses),
            formatAmount(c.profit),
          ])}
        />
        <Text style={s.note}>
          Income is confirmed student payments in LKR minus refunds, by payment and refund date. Tax
          is an estimate on positive profit only; monthly tax is on each month&apos;s own profit, so
          the months may not add up to the period&apos;s tax when some months make a loss. General
          expenses belong to no course.
        </Text>
      </Page>
    </Document>
  );
}

export function financePdf(r: FinanceReport) {
  return renderToBuffer(<FinancePdf r={r} />);
}
