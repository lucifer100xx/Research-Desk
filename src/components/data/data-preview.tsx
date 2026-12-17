"use client";

import * as React from "react";
import Papa from "papaparse";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { describe, formatStat, jsonToTable, type Table } from "@/lib/data-stats";

export type DataKind = "csv" | "tsv" | "json" | "xlsx" | "text";

export function dataKindFor(name: string, mime?: string | null): DataKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "csv" || mime === "text/csv") return "csv";
  if (ext === "tsv") return "tsv";
  if (ext === "json" || mime === "application/json") return "json";
  if (ext === "xlsx") return "xlsx";
  if (["txt", "md"].includes(ext) || mime?.startsWith("text/")) return "text";
  return null;
}

const MAX_ROWS = 200;

async function load(src: string, kind: DataKind): Promise<{ tables: { name: string; table: Table }[]; text?: string }> {
  const res = await fetch(src);
  if (!res.ok) throw new Error("download failed");
  if (kind === "xlsx") {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(await res.blob());
    return {
      tables: sheets.map((s) => {
        const [head = [], ...rest] = s.data;
        return { name: s.sheet, table: { columns: head.map((c, i) => (c == null || c === "" ? `Column ${i + 1}` : String(c))), rows: rest.map((r) => r.map((c) => (c == null ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c)))) } };
      }),
    };
  }
  const text = await res.text();
  if (kind === "text") return { tables: [], text: text.slice(0, 200_000) };
  if (kind === "json") {
    const table = jsonToTable(JSON.parse(text));
    return table ? { tables: [{ name: "Data", table }] } : { tables: [], text: text.slice(0, 200_000) };
  }
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy", delimiter: kind === "tsv" ? "\t" : "" });
  const [head = [], ...rest] = parsed.data;
  return { tables: [{ name: "Data", table: { columns: head.map((c, i) => c || `Column ${i + 1}`), rows: rest } }] };
}

export function DataPreview({ src, kind, className }: { src: string; kind: DataKind; className?: string }) {
  const [state, setState] = React.useState<{ tables: { name: string; table: Table }[]; text?: string } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [sheet, setSheet] = React.useState(0);
  const [view, setView] = React.useState<"rows" | "columns">("rows");

  React.useEffect(() => {
    let cancelled = false;
    load(src, kind)
      .then((s) => !cancelled && setState(s))
      .catch(() => !cancelled && setError("This file couldn't be previewed. Download it to open it locally."));
    return () => {
      cancelled = true;
    };
  }, [src, kind]);

  const current = state?.tables[sheet]?.table;
  const stats = React.useMemo(() => (current ? describe(current) : []), [current]);

  if (error) return <p className="rounded-lg border border-line bg-card-muted px-4 py-6 text-center text-[13.5px] text-muted">{error}</p>;
  if (!state)
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-muted">
        <Loader2 className="size-4 animate-spin" /> Loading preview…
      </div>
    );
  if (state.text !== undefined && !current)
    return <pre className="scrollbar-thin max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-card p-4 font-mono text-[12.5px] text-ink">{state.text}</pre>;
  if (!current) return <p className="text-[13px] text-muted">No rows found.</p>;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {state.tables.length > 1 ? (
          <select value={sheet} onChange={(e) => setSheet(Number(e.target.value))} className="rounded-md border border-line bg-card px-2 py-1 text-[13px]" aria-label="Sheet">
            {state.tables.map((t, i) => (
              <option key={t.name} value={i}>{t.name}</option>
            ))}
          </select>
        ) : null}
        <p className="text-[13px] text-muted">
          {current.rows.length.toLocaleString()} rows · {current.columns.length} columns
          {current.rows.length > MAX_ROWS ? ` · showing first ${MAX_ROWS}` : ""}
        </p>
        <div className="ml-auto inline-flex rounded-lg border border-line bg-card p-0.5 text-[12.5px]">
          {(["rows", "columns"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} className={cn("rounded-md px-2.5 py-1", view === v ? "bg-primary-soft text-primary" : "text-muted hover:text-ink")}>
              {v === "rows" ? "Rows" : "Column summary"}
            </button>
          ))}
        </div>
      </div>
      {view === "rows" ? (
        <div className="scrollbar-thin max-h-[65vh] overflow-auto rounded-xl border border-line bg-card">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-card-muted">
              <tr>
                <th className="border-b border-line px-2 py-1.5 text-right font-normal text-muted">#</th>
                {current.columns.map((c, i) => (
                  <th key={i} className="whitespace-nowrap border-b border-line px-3 py-1.5 text-left font-semibold text-heading">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {current.rows.slice(0, MAX_ROWS).map((r, i) => (
                <tr key={i} className="odd:bg-card even:bg-card-muted/40">
                  <td className="border-b border-line/60 px-2 py-1 text-right text-muted tabular-nums">{i + 1}</td>
                  {current.columns.map((_, j) => (
                    <td key={j} className="max-w-[280px] truncate border-b border-line/60 px-3 py-1 text-ink" title={r[j]}>{r[j]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stats.map((s) => (
            <div key={s.name} className="rounded-xl border border-line bg-card p-3.5">
              <p className="truncate font-medium text-heading" title={s.name}>{s.name}</p>
              <p className="mt-0.5 text-[12px] text-muted">
                {s.numeric ? "Numeric" : "Text"} · {s.filled.toLocaleString()} filled · {s.missing.toLocaleString()} missing · {s.unique.toLocaleString()} unique
              </p>
              {s.numeric ? (
                <dl className="mt-2 grid grid-cols-4 gap-1 text-[12px]">
                  {(["min", "median", "mean", "max"] as const).map((k) => (
                    <div key={k}>
                      <dt className="text-muted capitalize">{k}</dt>
                      <dd className="font-medium tabular-nums text-ink">{formatStat(s[k])}</dd>
                    </div>
                  ))}
                </dl>
              ) : s.top?.length ? (
                <ul className="mt-2 space-y-0.5 text-[12px]">
                  {s.top.map((t) => (
                    <li key={t.value} className="flex justify-between gap-2">
                      <span className="truncate text-ink">{t.value}</span>
                      <span className="tabular-nums text-muted">{t.count}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
