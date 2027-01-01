"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Label,
  LabelList,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { AGE_COLOURS, OTHER_COLOUR, SERIES_COLOURS } from "@/lib/insights";
import { formatMoney } from "@/lib/money";

/**
 * Charts of the Insights page (FR-2.7), on shadcn/ui charts. Money arrives as
 * text and becomes a number only to place a mark (NFR-5.1): tooltips print the text.
 */

const [NAVY, ORANGE] = SERIES_COLOURS;
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const plot = (money: string) => Number(money);

const axis = { tickLine: false, axisLine: false, tickMargin: 8 } as const;
/** Marks appear at once: an entry animation replays on resize and prints half drawn. */
const still = { isAnimationActive: false } as const;
const dot = (fill: string) => ({ r: 4, fill, stroke: "#fff", strokeWidth: 2 });

/** One tooltip line: colour key, name, and the exact amount. */
function MoneyLine({ colour, name, text }: { colour: string; name: string; text: string }) {
  return (
    <span className="flex w-full items-center gap-2">
      <span className="size-2.5 rounded-[2px]" style={{ background: colour }} aria-hidden />
      <span className="text-muted">{name}</span>
      <span className="ml-auto pl-3 font-medium tabular-nums">{text}</span>
    </span>
  );
}

/** Small ring for a percentage tile. */
export function RateRing({ value, label }: { value: number | null; label: string }) {
  const shown = Math.max(0, Math.min(100, value ?? 0));
  return (
    <ChartContainer
      config={{ value: { label, color: NAVY } }}
      className="aspect-square size-20 shrink-0"
      role="img"
      aria-label={value === null ? `${label}: no data` : `${label}: ${value}%`}
      initialDimension={{ width: 80, height: 80 }}
    >
      <RadialBarChart
        data={[{ value: shown }]}
        startAngle={90}
        endAngle={-270}
        innerRadius={30}
        outerRadius={39}
        accessibilityLayer={false}
      >
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <RadialBar
          {...still}
          dataKey="value"
          fill="var(--color-value)"
          background={{ fill: "#d9e1f5" }}
          cornerRadius={5}
        />
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-ink text-sm font-semibold"
        >
          {value === null ? "—" : `${Math.round(value)}%`}
        </text>
      </RadialBarChart>
    </ChartContainer>
  );
}

/** Trend line inside a tile; the full chart is further down the page. */
export function Sparkline({ values }: { values: number[] }) {
  return (
    <ChartContainer
      config={{ value: { color: NAVY } }}
      className="aspect-auto h-12 w-28 shrink-0"
      aria-hidden
      initialDimension={{ width: 112, height: 48 }}
    >
      <AreaChart
        data={values.map((value) => ({ value }))}
        margin={{ top: 4, right: 4, bottom: 4, left: 4 }}
        accessibilityLayer={false}
      >
        <Area
          {...still}
          dataKey="value"
          type="monotone"
          stroke="var(--color-value)"
          strokeWidth={2}
          fill="var(--color-value)"
          fillOpacity={0.1}
          dot={values.length === 1 ? dot(NAVY) : false}
          activeDot={false}
        />
      </AreaChart>
    </ChartContainer>
  );
}

const peopleConfig = {
  registrations: { label: "Registrations", color: NAVY },
  enrolments: { label: "Enrolments", color: ORANGE },
} satisfies ChartConfig;

/** Registrations as columns, enrolments as a line: both are people, on one scale. */
export function PeopleChart({
  data,
}: {
  data: { month: string; registrations: number; enrolments: number | null }[];
}) {
  return (
    <ChartContainer config={peopleConfig} className="aspect-auto h-72 w-full">
      <ComposedChart data={data} margin={{ left: -16, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" {...axis} />
        <YAxis allowDecimals={false} {...axis} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend
          itemSorter={null}
          verticalAlign="top"
          content={<ChartLegendContent verticalAlign="top" />}
        />
        <Bar
          {...still}
          dataKey="registrations"
          fill="var(--color-registrations)"
          radius={[4, 4, 0, 0]}
          maxBarSize={20}
        />
        <Line
          {...still}
          dataKey="enrolments"
          type="monotone"
          stroke="var(--color-enrolments)"
          strokeWidth={2}
          dot={dot(ORANGE)}
        />
      </ComposedChart>
    </ChartContainer>
  );
}

const sourceColour = (key: string, i: number) =>
  key === "other" ? OTHER_COLOUR : (SERIES_COLOURS[i] ?? OTHER_COLOUR);

/** Students by source, with the total in the middle and shares underneath. */
export function SourceDonut({
  groups,
  total,
}: {
  groups: { key: string; label: string; students: number; share: string }[];
  total: number;
}) {
  const config: ChartConfig = Object.fromEntries(
    groups.map((g, i) => [g.key, { label: g.label, color: sourceColour(g.key, i) }]),
  );
  return (
    <div>
      <ChartContainer config={config} className="mx-auto aspect-square h-56">
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent nameKey="key" hideLabel />} />
          <Pie
            {...still}
            data={groups.map((g, i) => ({ ...g, fill: sourceColour(g.key, i) }))}
            dataKey="students"
            nameKey="key"
            innerRadius="68%"
            outerRadius="95%"
            stroke="#fff"
            strokeWidth={2}
          >
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox)) return null;
                const { cx = 0, cy = 0 } = viewBox;
                return (
                  <text x={cx} y={cy} textAnchor="middle">
                    <tspan x={cx} dy="-0.1em" className="fill-ink text-3xl font-semibold">
                      {total}
                    </tspan>
                    <tspan x={cx} dy="1.7em" className="fill-muted text-xs">
                      {total === 1 ? "student" : "students"}
                    </tspan>
                  </text>
                );
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>
      <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm">
        {groups.map((g, i) => (
          <li key={g.key} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: sourceColour(g.key, i) }}
              aria-hidden
            />
            <span className="text-muted">{g.label}</span>
            <span className="ml-auto font-semibold tabular-nums">{g.share}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface CourseSeries {
  id: string;
  name: string;
  slot: number;
}

/** New enrolments per month, stacked by course. Courses past the fifth share "Other courses". */
export function CourseChart({
  courses,
  data,
}: {
  courses: CourseSeries[];
  data: { month: string; counts: Record<string, number> }[];
}) {
  const own = courses.filter((c) => c.slot < SERIES_COLOURS.length);
  const rest = courses.filter((c) => c.slot >= SERIES_COLOURS.length);
  const series = [
    ...own.map((c) => ({ key: `c${c.slot}`, label: c.name, colour: SERIES_COLOURS[c.slot]! })),
    ...(rest.length
      ? [
          {
            key: "rest",
            label: rest.length === 1 ? rest[0]!.name : "Other courses",
            colour: OTHER_COLOUR,
          },
        ]
      : []),
  ];
  const rows = data.map((d) => ({
    month: d.month,
    ...Object.fromEntries(own.map((c) => [`c${c.slot}`, d.counts[c.id] ?? 0])),
    ...(rest.length ? { rest: rest.reduce((n, c) => n + (d.counts[c.id] ?? 0), 0) } : {}),
  }));
  const config: ChartConfig = Object.fromEntries(
    series.map((s) => [s.key, { label: s.label, color: s.colour }]),
  );
  return (
    <ChartContainer config={config} className="aspect-auto h-72 w-full">
      <BarChart data={rows} margin={{ left: -16, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" {...axis} />
        <YAxis allowDecimals={false} {...axis} />
        <ChartTooltip content={<ChartTooltipContent />} />
        {series.length > 1 && (
          <ChartLegend
            itemSorter={null}
            verticalAlign="top"
            content={<ChartLegendContent verticalAlign="top" className="flex-wrap gap-y-1" />}
          />
        )}
        {series.map((s) => (
          <Bar
            {...still}
            key={s.key}
            dataKey={s.key}
            stackId="all"
            fill={`var(--color-${s.key})`}
            stroke="#fff"
            strokeWidth={1}
            maxBarSize={22}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}

const moneyConfig = {
  income: { label: "Income", color: NAVY },
  expenses: { label: "Expenses", color: ORANGE },
} satisfies ChartConfig;

/** Income and expenses per month, LKR, as in Finance. */
export function MoneyChart({
  data,
}: {
  data: { month: string; income: string | null; expenses: string | null }[];
}) {
  const rows = data.map((d) => ({
    month: d.month,
    income: d.income === null ? null : plot(d.income),
    expenses: d.expenses === null ? null : plot(d.expenses),
    text: { income: d.income, expenses: d.expenses },
  }));
  return (
    <ChartContainer config={moneyConfig} className="aspect-auto h-72 w-full">
      <LineChart data={rows} margin={{ left: 0, right: 12, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" {...axis} />
        <YAxis width={48} tickFormatter={(v: number) => compact.format(v)} {...axis} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(_value, name, _item, _i, row) => {
                const key = name as keyof typeof moneyConfig;
                const text = (row as unknown as (typeof rows)[number]).text[key];
                return (
                  <MoneyLine
                    colour={moneyConfig[key].color}
                    name={moneyConfig[key].label}
                    text={text === null ? "—" : formatMoney(text, "LKR")}
                  />
                );
              }}
            />
          }
        />
        <ChartLegend
          itemSorter={null}
          verticalAlign="top"
          content={<ChartLegendContent verticalAlign="top" />}
        />
        {(["income", "expenses"] as const).map((k) => (
          <Line
            {...still}
            key={k}
            dataKey={k}
            type="monotone"
            stroke={`var(--color-${k})`}
            strokeWidth={2}
            dot={dot(moneyConfig[k].color)}
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}

/** Overdue balances by age, LKR. */
export function OverdueChart({ data }: { data: { age: string; count: number; amount: string }[] }) {
  const rows = data.map((d) => ({ ...d, value: plot(d.amount) }));
  return (
    <ChartContainer config={{ value: { label: "Overdue" } }} className="aspect-auto h-48 w-full">
      <BarChart data={rows} margin={{ left: 0, right: 8, top: 20 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="age" {...axis} />
        <YAxis hide />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(_value, _name, _item, i, row) => {
                const d = row as unknown as (typeof rows)[number];
                return (
                  <MoneyLine
                    key={i}
                    colour={AGE_COLOURS[rows.findIndex((r) => r.age === d.age)] ?? ORANGE}
                    name={`${d.count} ${d.count === 1 ? "balance" : "balances"}`}
                    text={formatMoney(d.amount, "LKR")}
                  />
                );
              }}
            />
          }
        />
        <Bar {...still} dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={24}>
          {rows.map((r, i) => (
            <Cell key={r.age} fill={AGE_COLOURS[i]} />
          ))}
          <LabelList
            dataKey="value"
            position="top"
            fill="var(--color-ink)"
            formatter={(v) => compact.format(Number(v))}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
