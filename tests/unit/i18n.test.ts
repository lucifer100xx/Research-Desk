import { describe, expect, it } from "vitest";
import { DICTIONARIES, fmt, localizeDigits, num, plural } from "@/lib/i18n";
import { formatDate, formatShortDate } from "@/lib/utils";
import { describeActivity, type ActivityRow } from "@/lib/activity";

type Tree = { [k: string]: string | readonly string[] | Tree };

function leaves(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) => {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") return [[path, v] as [string, string]];
    if (Array.isArray(v)) return v.map((s, i) => [`${path}[${i}]`, s] as [string, string]);
    return leaves(v as Tree, path);
  });
}

const slots = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("Bengali dictionary", () => {
  const en = new Map(leaves(DICTIONARIES.en as unknown as Tree));
  const bn = new Map(leaves(DICTIONARIES.bn as unknown as Tree));

  it("has every English string and no extras", () => {
    expect([...bn.keys()].sort()).toEqual([...en.keys()].sort());
  });

  it("fills every string", () => {
    for (const [k, v] of bn) expect(v.trim(), k).not.toBe("");
  });

  it("keeps the same {slots} as English", () => {
    for (const [k, v] of en) expect(slots(bn.get(k)!), k).toEqual(slots(v));
  });
});

describe("formatting", () => {
  it("writes Bengali numerals", () => {
    expect(localizeDigits("Room 2026", "bn")).toBe("Room ২০২৬");
    expect(num(42, "bn")).toBe("৪২");
    expect(num(42, "en")).toBe("42");
  });

  it("fills slots and picks plural forms", () => {
    expect(fmt("{n} overdue", { n: 3 }, "bn")).toBe("৩ overdue");
    expect(plural(DICTIONARIES.en.common.resourcesCount, 1, "en")).toBe("1 resource");
    expect(plural(DICTIONARIES.en.common.resourcesCount, 2, "en")).toBe("2 resources");
    expect(plural(DICTIONARIES.bn.common.resourcesCount, 12, "bn")).toBe("১২টি রিসোর্স");
  });

  it("formats dates day-first in Bengali", () => {
    expect(formatShortDate("2026-12-18", "bn")).toBe("১৮ ডিসে");
    expect(formatDate("2026-01-03", undefined, "bn")).toBe("৩ জানু ২০২৬");
    expect(formatShortDate("2026-12-18")).toBe("Dec 18");
  });

  it("describes activity in the chosen language", () => {
    const row: ActivityRow = { id: 1, action: "task.moved", entity_type: "task", entity_id: null, entity_title: "Draft survey", metadata: { to: "in_review" }, created_at: "2026-12-01T00:00:00Z", actor_id: null };
    expect(describeActivity(row)).toEqual({ verb: "moved", object: "Draft survey → In Review" });
    expect(describeActivity(row, DICTIONARIES.bn)).toEqual({ verb: "সরিয়েছেন", object: "Draft survey → পর্যালোচনাধীন" });
  });
});
