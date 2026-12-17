"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type WeekRow = { week: string; resources: number; notes: number; findings: number; tasks_completed: number; reviews: number };

const PARTS: { key: keyof Omit<WeekRow, "week">; label: string }[] = [
  { key: "resources", label: "Sources added" },
  { key: "notes", label: "Notes" },
  { key: "findings", label: "Findings" },
  { key: "tasks_completed", label: "Tasks completed" },
  { key: "reviews", label: "Reviews" },
];

const fmtWeek = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** One series (total recorded actions per week); the tooltip and table break it down. */
export function ActivityChart({ rows }: { rows: WeekRow[] }) {
  const [view, setView] = React.useState<"chart" | "table">("chart");
  const data = rows.map((r) => ({ ...r, total: PARTS.reduce((s, p) => s + r[p.key], 0), label: fmtWeek(r.week) }));
  const any = data.some((d) => d.total > 0);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <div className="flex rounded-md border border-line p-0.5 text-[12px]" role="group" aria-label="Chart or table">
          {(["chart", "table"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={view === v ? "rounded bg-card-muted px-2 py-0.5 font-medium text-heading" : "px-2 py-0.5 text-muted"}>
              {v === "chart" ? "Chart" : "Table"}
            </button>
          ))}
        </div>
      </div>
      {view === "table" || !any ? (
        !any ? (
          <p className="py-8 text-center text-[13px] text-muted">No recorded activity in these weeks.</p>
        ) : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th scope="col" className="py-1.5 pr-3 font-medium">Week of</th>
                  {PARTS.map((p) => <th key={p.key} scope="col" className="px-2 py-1.5 text-right font-medium">{p.label}</th>)}
                  <th scope="col" className="py-1.5 pl-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.week} className="border-b border-line last:border-0">
                    <th scope="row" className="py-1.5 pr-3 text-left font-normal">{d.label}</th>
                    {PARTS.map((p) => <td key={p.key} className="px-2 py-1.5 text-right tabular-nums">{d[p.key]}</td>)}
                    <td className="py-1.5 pl-2 text-right font-medium tabular-nums">{d.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="h-56" role="img" aria-label={`Recorded actions per week. ${data.map((d) => `${d.label}: ${d.total}`).join(", ")}`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--muted)", fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} width={40} />
              <Tooltip
                cursor={{ fill: "var(--card-muted)" }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as (typeof data)[number];
                  return (
                    <div className="rounded-lg border border-line bg-card px-3 py-2 text-[12px] shadow-md">
                      <p className="font-medium text-heading">Week of {d.label}: {d.total}</p>
                      <ul className="mt-1 space-y-0.5 text-ink">
                        {PARTS.filter((p) => d[p.key]).map((p) => <li key={p.key} className="flex justify-between gap-4"><span className="text-muted">{p.label}</span><span className="tabular-nums">{d[p.key]}</span></li>)}
                      </ul>
                    </div>
                  );
                }}
              />
              <Bar dataKey="total" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
