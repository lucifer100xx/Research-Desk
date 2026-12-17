export type Table = { columns: string[]; rows: string[][] };

export type ColumnStats = {
  name: string;
  filled: number;
  missing: number;
  unique: number;
  numeric: boolean;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  top?: { value: string; count: number }[];
};

const NUMBER = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;

export function toNumber(v: string): number | null {
  const t = v.trim();
  if (!t || !NUMBER.test(t)) return null;
  const n = Number(t.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Descriptive statistics only: nothing here infers or invents values. */
export function describe(table: Table): ColumnStats[] {
  return table.columns.map((name, i) => {
    const values = table.rows.map((r) => (r[i] ?? "").trim());
    const filled = values.filter(Boolean);
    const nums = filled.map(toNumber).filter((n): n is number => n !== null);
    const numeric = filled.length > 0 && nums.length / filled.length >= 0.9;
    const counts = new Map<string, number>();
    for (const v of filled) counts.set(v, (counts.get(v) ?? 0) + 1);
    const stats: ColumnStats = { name, filled: filled.length, missing: values.length - filled.length, unique: counts.size, numeric };
    if (numeric && nums.length) {
      const sorted = [...nums].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      stats.min = sorted[0];
      stats.max = sorted[sorted.length - 1];
      stats.mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      stats.median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    } else {
      stats.top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([value, count]) => ({ value, count }));
    }
    return stats;
  });
}

/** Flattens JSON (array of objects, or an object holding one) into a table. */
export function jsonToTable(data: unknown): Table | null {
  let arr: unknown = data;
  if (arr && !Array.isArray(arr) && typeof arr === "object") {
    const firstArray = Object.values(arr as Record<string, unknown>).find(Array.isArray);
    arr = firstArray ?? [arr];
  }
  if (!Array.isArray(arr) || !arr.length) return null;
  const columns: string[] = [];
  for (const row of arr.slice(0, 500)) {
    if (row && typeof row === "object" && !Array.isArray(row)) for (const k of Object.keys(row)) if (!columns.includes(k)) columns.push(k);
  }
  if (!columns.length) return { columns: ["value"], rows: arr.map((v) => [stringify(v)]) };
  return {
    columns,
    rows: arr.map((row) => columns.map((c) => stringify(row && typeof row === "object" ? (row as Record<string, unknown>)[c] : undefined))),
  };
}

function stringify(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function formatStat(n: number | undefined) {
  if (n === undefined) return "–";
  return Math.abs(n) >= 1000 || Number.isInteger(n) ? n.toLocaleString() : n.toFixed(2);
}
