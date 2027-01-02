import * as React from "react";
import { SCORE_CRITERIA, SCORE_MAX_TOTAL, VERDICT_LABEL, type VerdictValue } from "@/lib/mocks";

interface ScoredMock {
  number: number;
  score: {
    technical: number;
    measurement: number;
    commercial: number;
    communication: number;
    confidence: number;
    total: number;
    verdict: VerdictValue | null;
  };
}

function Change({ from, to }: { from: number; to: number }) {
  const d = to - from;
  if (d === 0) return <span className="text-muted">no change</span>;
  return (
    <span className={d > 0 ? "font-medium text-success" : "font-medium text-danger"}>
      {d > 0 ? `+${d}` : d}
    </span>
  );
}

/**
 * FR-10.7: a candidate's scores across their mocks, criterion by criterion,
 * with the change from the first scored mock to the latest.
 */
export function ScoreProgress({ mocks, caption }: { mocks: ScoredMock[]; caption: string }) {
  const scored = [...mocks].sort((a, b) => a.number - b.number);
  if (!scored.length) return null;
  const first = scored[0]!;
  const last = scored[scored.length - 1]!;
  const showChange = scored.length > 1;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scores">
      <table className="w-full min-w-[18rem] border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-left">
            <th scope="col" className="border border-line px-3 py-2 font-semibold">
              Criterion (1 to 10)
            </th>
            {scored.map((m) => (
              <th
                key={m.number}
                scope="col"
                className="border border-line px-3 py-2 text-right font-semibold"
              >
                Mock {m.number}
              </th>
            ))}
            {showChange && (
              <th scope="col" className="border border-line px-3 py-2 text-right font-semibold">
                Change
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {SCORE_CRITERIA.map((c) => (
            <tr key={c.key}>
              <th scope="row" className="border border-line px-3 py-2 text-left font-normal">
                {c.label}
              </th>
              {scored.map((m) => (
                <td key={m.number} className="border border-line px-3 py-2 text-right tabular-nums">
                  {m.score[c.key]}
                </td>
              ))}
              {showChange && (
                <td className="border border-line px-3 py-2 text-right tabular-nums">
                  <Change from={first.score[c.key]} to={last.score[c.key]} />
                </td>
              )}
            </tr>
          ))}
          <tr className="font-semibold">
            <th scope="row" className="border border-line px-3 py-2 text-left">
              Total (out of {SCORE_MAX_TOTAL})
            </th>
            {scored.map((m) => (
              <td key={m.number} className="border border-line px-3 py-2 text-right tabular-nums">
                {m.score.total}
              </td>
            ))}
            {showChange && (
              <td className="border border-line px-3 py-2 text-right tabular-nums">
                <Change from={first.score.total} to={last.score.total} />
              </td>
            )}
          </tr>
          <tr className="text-xs text-muted">
            <th scope="row" className="py-1 pr-3 text-left font-normal">
              Recommendation
            </th>
            {scored.map((m) => (
              <td key={m.number} className="px-2 py-1 text-right">
                {m.score.verdict ? VERDICT_LABEL[m.score.verdict] : "—"}
              </td>
            ))}
            {showChange && <td />}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
