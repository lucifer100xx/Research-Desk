"use client";

import * as React from "react";
import Link from "next/link";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { ArrowUpRight, Crosshair, Maximize2, Minus, Plus, Search, Table2, Waypoints, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  EDGE_INVERSE,
  EDGE_LABEL,
  NODE_LABEL,
  NODE_SINGULAR,
  NODE_TYPES,
  degrees,
  filterGraph,
  type Graph,
  type GraphEdge,
  type GraphNode,
  type NodeType,
} from "@/lib/graph";
import { cn } from "@/lib/utils";
import { BASE_RADIUS, NodeGlyph, NodeShape } from "./node-shape";

type Point = { x: number; y: number };
type View = { key: string; x: number; y: number; w: number; h: number };

const STATUS_WORD: Record<string, string> = {
  verified: "Verified",
  draft: "Draft",
  submitted: "Submitted",
  in_review: "In review",
  under_review: "Under review",
  pending_review: "Waiting for review",
  changes_requested: "Changes requested",
  rejected: "Rejected",
  collected: "Collected",
  todo: "To do",
  in_progress: "In progress",
  completed: "Completed",
  open: "Open",
  addressed: "Addressed",
};

/** Seeded so the same workspace always lays out the same way. */
function lcg(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function hashKey(ids: string[]) {
  let h = 2166136261;
  for (const id of ids) for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return `${ids.length}:${(h >>> 0).toString(36)}`;
}

const radiusFor = (n: GraphNode, deg: number) => BASE_RADIUS[n.type] + Math.min(8, Math.sqrt(deg) * 1.6);

function layout(g: Graph, deg: Map<string, number>): Map<string, Point> {
  type SimNode = SimulationNodeDatum & { id: string; r: number; type: NodeType };
  const nodes: SimNode[] = g.nodes.map((n) => ({ id: n.id, type: n.type, r: radiusFor(n, deg.get(n.id) ?? 0) }));
  const links = g.edges.map((e) => ({ source: e.source, target: e.target }));
  const sim = forceSimulation(nodes)
    .randomSource(lcg(7))
    .force(
      "link",
      forceLink<SimNode, { source: string; target: string }>(links)
        .id((d) => d.id)
        .distance(95)
        .strength(0.45),
    )
    .force("charge", forceManyBody<SimNode>().strength((d) => (d.type === "question" ? -520 : -230)).distanceMax(520))
    // Leave room for the label under each shape.
    .force("collide", forceCollide<SimNode>((d) => d.r + 16).strength(0.9))
    .force("x", forceX<SimNode>(0).strength(0.035))
    .force("y", forceY<SimNode>(0).strength(0.05))
    .stop();
  const ticks = Math.min(320, Math.max(120, 60000 / Math.max(1, nodes.length)));
  for (let i = 0; i < ticks; i++) sim.tick();
  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}

/** Frames every node, never zooming in past one unit per screen pixel so small graphs stay readable. */
function fit(pos: Map<string, Point>, key: string, screen: { w: number; h: number }): View {
  if (!pos.size) return { key, x: -screen.w / 2, y: -screen.h / 2, w: screen.w, h: screen.h };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pos.values()) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  // Wider sideways: labels hang either side of their node.
  let w = maxX - minX + 220;
  let h = maxY - minY + 110;
  // Match the screen's shape, then don't magnify beyond 1:1.
  const aspect = screen.w / screen.h;
  if (w / h > aspect) h = w / aspect;
  else w = h * aspect;
  if (w < screen.w) {
    w = screen.w;
    h = screen.h;
  }
  return { key, x: (minX + maxX) / 2 - w / 2, y: (minY + maxY) / 2 - h / 2, w, h };
}

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function KnowledgeGraph({ graph, truncated }: { graph: Graph; truncated?: boolean }) {
  const [types, setTypes] = React.useState<Set<NodeType>>(() => new Set(NODE_TYPES));
  const [connectedOnly, setConnectedOnly] = React.useState(true);
  const [focus, setFocus] = React.useState<string | null>(null);
  const [depth, setDepth] = React.useState<1 | 2>(1);
  const [tab, setTab] = React.useState<"graph" | "table">("graph");
  const [query, setQuery] = React.useState("");
  const [hover, setHover] = React.useState<{ id: string; x: number; y: number } | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);

  const byId = React.useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph]);
  const allDeg = React.useMemo(() => degrees(graph), [graph]);
  const counts = React.useMemo(() => {
    const c = Object.fromEntries(NODE_TYPES.map((t) => [t, 0])) as Record<NodeType, number>;
    for (const n of graph.nodes) c[n.type]++;
    return c;
  }, [graph]);

  const view = React.useMemo(() => filterGraph(graph, { types, connectedOnly, focus, depth }), [graph, types, connectedOnly, focus, depth]);
  const deg = React.useMemo(() => degrees(view), [view]);
  const key = React.useMemo(() => hashKey(view.nodes.map((n) => n.id)), [view]);
  const basePos = React.useMemo(() => layout(view, deg), [view, deg]);

  // Dragged nodes and the camera belong to one layout; a new filter starts fresh.
  const [dragged, setDragged] = React.useState<{ key: string; pos: Record<string, Point> }>({ key: "", pos: {} });
  const [camera, setCamera] = React.useState<View | null>(null);
  const pos = React.useCallback(
    (id: string) => (dragged.key === key ? dragged.pos[id] : undefined) ?? basePos.get(id) ?? { x: 0, y: 0 },
    [dragged, key, basePos],
  );
  const [screen, setScreen] = React.useState({ w: 900, h: 640 });
  const fitted = React.useMemo(() => fit(basePos, key, screen), [basePos, key, screen]);
  const vb = camera && camera.key === key ? camera : fitted;

  const neighbours = React.useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of view.edges) {
      if (!m.has(e.source)) m.set(e.source, new Set());
      if (!m.has(e.target)) m.set(e.target, new Set());
      m.get(e.source)!.add(e.target);
      m.get(e.target)!.add(e.source);
    }
    return m;
  }, [view]);

  const active = hover?.id ?? selected;
  const lit = React.useMemo(() => {
    if (!active) return null;
    return new Set([active, ...(neighbours.get(active) ?? [])]);
  }, [active, neighbours]);

  const matches = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return view.nodes.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 8);
  }, [query, view]);

  // ---- camera ---------------------------------------------------------------
  const svgRef = React.useRef<SVGSVGElement>(null);
  const toSvg = (clientX: number, clientY: number): Point => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const zoomAt = React.useCallback(
    (factor: number, at?: Point) => {
      setCamera((c) => {
        const cur = c && c.key === key ? c : fitted;
        const w = Math.min(fitted.w * 4, Math.max(screen.w / 4, cur.w / factor));
        const h = (w / cur.w) * cur.h;
        const cx = at?.x ?? cur.x + cur.w / 2;
        const cy = at?.y ?? cur.y + cur.h / 2;
        return { key, w, h, x: cx - ((cx - cur.x) / cur.w) * w, y: cy - ((cy - cur.y) / cur.h) * h };
      });
    },
    [key, fitted, screen.w],
  );
  const centerOn = (id: string) => {
    const p = pos(id);
    setCamera((c) => {
      const cur = c && c.key === key ? c : fitted;
      const w = Math.min(cur.w, Math.max(screen.w * 0.8, fitted.w / 2));
      const h = (w / cur.w) * cur.h;
      return { key, w, h, x: p.x - w / 2, y: p.y - h / 2 };
    });
  };

  // Track the canvas size so fitting knows the screen's shape.
  React.useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setScreen((s) => (Math.abs(s.w - width) < 1 && Math.abs(s.h - height) < 1 ? s : { w: width, h: height }));
    });
    ro.observe(svg);
    return () => ro.disconnect();
  }, [tab, view.nodes.length]);

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  React.useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const ctm = svg.getScreenCTM();
      const at = ctm ? new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()) : undefined;
      zoomAt(Math.exp(-e.deltaY * 0.0015), at ? { x: at.x, y: at.y } : undefined);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [zoomAt, tab]);

  // Pointer handling: drag a node, pan the background, pinch with two fingers.
  const pointers = React.useRef(new Map<number, Point>());
  const gesture = React.useRef<
    | { kind: "node"; id: string; start: Point; moved: boolean }
    | { kind: "pan"; start: Point; view: View }
    | { kind: "pinch"; dist: number; view: View }
    | null
  >(null);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { kind: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y), view: vb };
      return;
    }
    const nodeEl = (e.target as Element).closest("[data-node]");
    const id = nodeEl?.getAttribute("data-node");
    if (id) gesture.current = { kind: "node", id, start: { x: e.clientX, y: e.clientY }, moved: false };
    else gesture.current = { kind: "pan", start: { x: e.clientX, y: e.clientY }, view: vb };
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const svg = svgRef.current!;
    const scale = vb.w / svg.clientWidth;
    if (g.kind === "pinch" && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const factor = d / Math.max(1, g.dist);
      const mid = toSvg((a.x + b.x) / 2, (a.y + b.y) / 2);
      const w = Math.min(fitted.w * 4, Math.max(screen.w / 4, g.view.w / factor));
      const h = (w / g.view.w) * g.view.h;
      setCamera({ key, w, h, x: mid.x - ((mid.x - g.view.x) / g.view.w) * w, y: mid.y - ((mid.y - g.view.y) / g.view.h) * h });
    } else if (g.kind === "pan") {
      setCamera({ ...g.view, key, x: g.view.x - (e.clientX - g.start.x) * scale, y: g.view.y - (e.clientY - g.start.y) * scale });
    } else if (g.kind === "node") {
      if (!g.moved && Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) < 4) return;
      g.moved = true;
      setHover(null);
      const p = toSvg(e.clientX, e.clientY);
      setDragged((d) => ({ key, pos: { ...(d.key === key ? d.pos : {}), [g.id]: p } }));
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.kind === "node" && !g.moved) setSelected(g.id);
    if (g?.kind === "pan" && Math.hypot(e.clientX - g.start.x, e.clientY - g.start.y) < 4) setSelected(null);
    gesture.current = pointers.current.size ? gesture.current : null;
  };

  const toggleType = (t: NodeType) =>
    setTypes((cur) => {
      const next = new Set(cur);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next.size ? next : cur;
    });

  const sel = selected ? byId.get(selected) : null;

  // Greedy label placement: important labels first, skip any that would overlap one already placed.
  // Label size is in graph units, so zooming in frees room and more labels appear.
  const labels = React.useMemo(() => {
    const unitsPerPx = vb.w / screen.w;
    const charW = 5.9 * unitsPerPx;
    const lineH = 14 * unitsPerPx;
    const priority = (n: GraphNode) =>
      (n.id === selected ? 1e6 : 0) + (n.id === hover?.id ? 1e6 : 0) + (lit?.has(n.id) ? 1e4 : 0) + (n.type === "question" ? 1e3 : 0) + (deg.get(n.id) ?? 0);
    type Box = { x1: number; y1: number; x2: number; y2: number; owner?: string };
    // Shapes are obstacles too, so a label never sits on top of another node.
    const placed: Box[] = view.nodes.map((n) => {
      const p = pos(n.id);
      const r = radiusFor(n, deg.get(n.id) ?? 0) + 2;
      return { x1: p.x - r, y1: p.y - r, x2: p.x + r, y2: p.y + r, owner: n.id };
    });
    const out = new Map<string, string>();
    for (const n of [...view.nodes].sort((a, b) => priority(b) - priority(a))) {
      if (lit && !lit.has(n.id)) continue;
      const text = truncate(n.label, n.type === "question" ? 40 : 30);
      const p = pos(n.id);
      const r = radiusFor(n, deg.get(n.id) ?? 0);
      const w = text.length * charW;
      const box = { x1: p.x - w / 2, y1: p.y + r + 2 * unitsPerPx, x2: p.x + w / 2, y2: p.y + r + 2 * unitsPerPx + lineH };
      const forced = n.id === selected || n.id === hover?.id;
      if (!forced && placed.some((b) => b.owner !== n.id && box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1)) continue;
      placed.push(box);
      out.set(n.id, text);
    }
    return out;
  }, [view.nodes, vb.w, screen.w, selected, hover?.id, lit, deg, pos]);

  if (!graph.nodes.length) return null;

  return (
    <div className="space-y-3">
      {/* Filters and legend share one row: each chip shows its shape, colour and count. */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show node types" className="flex flex-wrap gap-1.5">
          {NODE_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={types.has(t)}
              onClick={() => toggleType(t)}
              disabled={!counts[t]}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] transition",
                types.has(t) && counts[t] ? "border-line-strong bg-card text-ink" : "border-line bg-transparent text-muted opacity-70",
                "disabled:cursor-not-allowed disabled:opacity-40",
              )}
            >
              <NodeGlyph type={t} />
              {NODE_LABEL[t]}
              <span className="tabular-nums text-muted">{counts[t]}</span>
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 text-[12.5px] text-muted">
          <input type="checkbox" checked={connectedOnly} onChange={(e) => setConnectedOnly(e.target.checked)} className="accent-[var(--primary)]" />
          Hide unlinked items
        </label>
        <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label="View">
          <button type="button" aria-pressed={tab === "graph"} onClick={() => setTab("graph")} className={cn("flex items-center gap-1 rounded-md px-2.5 py-1 text-[12.5px]", tab === "graph" ? "bg-primary-soft text-primary" : "text-muted hover:text-ink")}>
            <Waypoints className="size-3.5" /> Graph
          </button>
          <button type="button" aria-pressed={tab === "table"} onClick={() => setTab("table")} className={cn("flex items-center gap-1 rounded-md px-2.5 py-1 text-[12.5px]", tab === "table" ? "bg-primary-soft text-primary" : "text-muted hover:text-ink")}>
            <Table2 className="size-3.5" /> Connections
          </button>
        </div>
      </div>

      {focus ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary-soft/50 px-3 py-2 text-[13px]">
          <Crosshair className="size-4 text-primary" />
          <span>
            Showing what&apos;s linked to <strong className="font-medium text-heading">{truncate(byId.get(focus)?.label ?? "", 70)}</strong>
          </span>
          <select
            aria-label="How far to follow links"
            value={depth}
            onChange={(e) => setDepth(Number(e.target.value) as 1 | 2)}
            className="rounded-md border border-line bg-card px-1.5 py-0.5 text-[12.5px]"
          >
            <option value={1}>Direct links</option>
            <option value={2}>Two steps out</option>
          </select>
          <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setFocus(null)}>
            <X /> Show everything
          </Button>
        </div>
      ) : null}

      {tab === "graph" ? (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="relative overflow-hidden rounded-xl border border-line bg-card">
            <div className="absolute left-3 top-3 z-10 w-[min(280px,calc(100%-7rem))]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && matches[0]) {
                      setSelected(matches[0].id);
                      centerOn(matches[0].id);
                      setQuery("");
                    }
                  }}
                  placeholder="Find in graph…"
                  aria-label="Find in graph"
                  className="h-8 w-full rounded-lg border border-line bg-card/95 pl-8 pr-2 text-[13px] text-ink shadow-sm focus:border-primary focus:outline-none"
                />
              </div>
              {matches.length ? (
                <ul className="mt-1 overflow-hidden rounded-lg border border-line bg-card shadow-md" role="listbox" aria-label="Matches">
                  {matches.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => {
                          setSelected(m.id);
                          centerOn(m.id);
                          setQuery("");
                        }}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] hover:bg-card-muted"
                      >
                        <NodeGlyph type={m.type} verified={m.verified} />
                        <span className="truncate">{m.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="absolute right-3 top-3 z-10 flex flex-col gap-1">
              <Button size="icon-sm" variant="secondary" aria-label="Zoom in" onClick={() => zoomAt(1.35)}>
                <Plus />
              </Button>
              <Button size="icon-sm" variant="secondary" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.35)}>
                <Minus />
              </Button>
              <Button size="icon-sm" variant="secondary" aria-label="Fit to screen" onClick={() => setCamera(null)}>
                <Maximize2 />
              </Button>
            </div>

            {view.nodes.length ? (
              <svg
                ref={svgRef}
                role="group"
                aria-label={`Knowledge graph with ${view.nodes.length} items and ${view.edges.length} links. Use the Connections view for a table.`}
                viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
                className="block h-[62vh] min-h-[380px] w-full cursor-grab touch-none select-none active:cursor-grabbing lg:h-[640px]"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onPointerLeave={() => setHover(null)}
              >
                <g>
                  {view.edges.map((e: GraphEdge, i) => {
                    const a = pos(e.source);
                    const b = pos(e.target);
                    const on = lit ? lit.has(e.source) && lit.has(e.target) && (e.source === active || e.target === active) : false;
                    return (
                      <line
                        key={i}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke={on ? "var(--text)" : "var(--border-strong)"}
                        strokeWidth={on ? 1.75 : 1.1}
                        strokeDasharray={e.kind === "contradicts" ? "5 4" : undefined}
                        opacity={lit && !on ? 0.25 : 1}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </g>
                <g>
                  {view.nodes.map((n) => {
                    const p = pos(n.id);
                    const r = radiusFor(n, deg.get(n.id) ?? 0);
                    const dim = lit && !lit.has(n.id);
                    const isSel = n.id === selected;
                    return (
                      <g
                        key={n.id}
                        data-node={n.id}
                        transform={`translate(${p.x},${p.y})`}
                        opacity={dim ? 0.22 : 1}
                        tabIndex={0}
                        role="button"
                        aria-pressed={isSel}
                        aria-label={`${NODE_SINGULAR[n.type]}: ${n.label}${n.status ? `, ${STATUS_WORD[n.status] ?? n.status}` : ""}, ${deg.get(n.id) ?? 0} links`}
                        className="cursor-pointer outline-none [&:focus-visible>circle.focus]:opacity-100"
                        onPointerEnter={(e) => {
                          if (gesture.current?.kind === "pan") return;
                          const box = svgRef.current!.getBoundingClientRect();
                          setHover({ id: n.id, x: e.clientX - box.left, y: e.clientY - box.top });
                        }}
                        onPointerLeave={() => setHover((h) => (h?.id === n.id ? null : h))}
                        onFocus={() => setSelected(n.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") window.location.assign(n.href);
                          if (e.key === "Escape") setSelected(null);
                        }}
                      >
                        {/* Hit target bigger than the mark. */}
                        <circle r={Math.max(r + 6, 12)} fill="transparent" />
                        <circle className="focus" r={r + 6} fill="none" stroke="var(--primary)" strokeWidth={2} opacity={isSel ? 1 : 0} vectorEffect="non-scaling-stroke" />
                        <NodeShape type={n.type} r={r} verified={n.verified} />
                        {labels.has(n.id) ? (
                          <text
                            y={r + 12 * (vb.w / screen.w)}
                            textAnchor="middle"
                            className={cn("pointer-events-none fill-[var(--text)]", n.type === "question" && "fill-[var(--heading)] font-semibold")}
                            style={{ fontSize: 11 * (vb.w / screen.w), paintOrder: "stroke", stroke: "var(--card)", strokeWidth: 3 * (vb.w / screen.w), strokeLinejoin: "round" }}
                          >
                            {labels.get(n.id)}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </g>
              </svg>
            ) : (
              <div className="flex h-[380px] items-center justify-center px-6 text-center text-[13.5px] text-muted">
                Nothing matches these filters. Turn on more item types, or show unlinked items.
              </div>
            )}

            {hover && byId.get(hover.id) ? (
              <Tooltip node={byId.get(hover.id)!} links={deg.get(hover.id) ?? 0} x={hover.x} y={hover.y} />
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-card-muted/50 px-3 py-2 text-[11.5px] text-muted">
              <span className="flex items-center gap-1.5">
                <svg width="22" height="6" aria-hidden>
                  <line x1="0" y1="3" x2="22" y2="3" stroke="var(--border-strong)" strokeWidth="1.5" />
                </svg>
                Linked
              </span>
              <span className="flex items-center gap-1.5">
                <svg width="22" height="6" aria-hidden>
                  <line x1="0" y1="3" x2="22" y2="3" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="5 4" />
                </svg>
                Contradicts
              </span>
              <span className="flex items-center gap-1.5">
                <NodeGlyph type="finding" verified /> Ringed finding = verified
              </span>
              <span className="ml-auto hidden sm:inline">Drag to pan · scroll to zoom · drag a node to move it</span>
            </div>
          </div>

          <aside aria-label="Selected item" className="rounded-xl border border-line bg-card p-4 xl:max-h-[700px] xl:overflow-auto">
            {sel ? (
              <SelectedPanel
                node={sel}
                links={view.edges.filter((e) => e.source === sel.id || e.target === sel.id)}
                byId={byId}
                totalLinks={allDeg.get(sel.id) ?? 0}
                focused={focus === sel.id}
                onFocus={() => {
                  setFocus(sel.id);
                  setCamera(null);
                }}
                onPick={(id) => {
                  setSelected(id);
                  centerOn(id);
                }}
                onClose={() => setSelected(null)}
              />
            ) : (
              <div className="space-y-3 text-[13px] leading-relaxed text-muted">
                <h2 className="font-heading text-[16px] font-semibold text-heading">How to read this</h2>
                <p>Each shape is something in this workspace. Lines are links people made: a finding citing a source, a task tied to a question, a note written about a paper.</p>
                <p>Bigger shapes have more links. Select one to see what it connects to, or focus on it to hide the rest.</p>
                <p>Nothing here is guessed. If two things should be connected, link them where they live and they&apos;ll show up here.</p>
              </div>
            )}
          </aside>
        </div>
      ) : (
        <ConnectionsTable graph={view} byId={byId} />
      )}

      <p className="text-[12px] text-muted">
        {view.nodes.length} of {graph.nodes.length} items · {view.edges.length} links shown.
        {truncated ? " Very large workspaces show their most recently updated items only." : ""} Private notes appear only for their authors.
      </p>
    </div>
  );
}

function Tooltip({ node, links, x, y }: { node: GraphNode; links: number; x: number; y: number }) {
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 max-w-[260px] rounded-lg border border-line bg-card px-3 py-2 text-[12.5px] shadow-md"
      style={{ left: Math.max(8, x + 14), top: Math.max(8, y + 14) }}
    >
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted">
        <NodeGlyph type={node.type} verified={node.verified} size={12} /> {NODE_SINGULAR[node.type]}
      </div>
      <div className="mt-0.5 font-medium leading-snug text-ink">{truncate(node.label, 120)}</div>
      <div className="mt-1 text-[11.5px] text-muted">
        {node.status ? `${STATUS_WORD[node.status] ?? node.status} · ` : ""}
        {links} {links === 1 ? "link" : "links"}
      </div>
    </div>
  );
}

function SelectedPanel({
  node,
  links,
  byId,
  totalLinks,
  focused,
  onFocus,
  onPick,
  onClose,
}: {
  node: GraphNode;
  links: GraphEdge[];
  byId: Map<string, GraphNode>;
  totalLinks: number;
  focused: boolean;
  onFocus: () => void;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
          <NodeGlyph type={node.type} verified={node.verified} /> {NODE_SINGULAR[node.type]}
        </span>
        <button type="button" onClick={onClose} aria-label="Close" className="ml-auto rounded p-0.5 text-muted hover:text-ink">
          <X className="size-4" />
        </button>
      </div>
      <h2 className="mt-1.5 font-heading text-[17px] font-semibold leading-snug text-heading">{node.label}</h2>
      {node.status ? <p className="mt-1 text-[12.5px] text-muted">{STATUS_WORD[node.status] ?? node.status}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" asChild>
          <Link href={node.href}>
            Open <ArrowUpRight className="size-3.5" />
          </Link>
        </Button>
        {!focused && totalLinks ? (
          <Button size="sm" variant="secondary" onClick={onFocus}>
            <Crosshair className="size-3.5" /> Focus here
          </Button>
        ) : null}
      </div>
      <h3 className="mt-5 text-[11.5px] font-semibold uppercase tracking-wide text-muted">
        Links {links.length !== totalLinks ? `(${links.length} of ${totalLinks} shown)` : `(${links.length})`}
      </h3>
      {links.length ? (
        <ul className="mt-2 space-y-1">
          {links.map((e, i) => {
            const outgoing = e.source === node.id;
            const other = byId.get(outgoing ? e.target : e.source);
            if (!other) return null;
            return (
              <li key={i}>
                <button type="button" onClick={() => onPick(other.id)} className="flex w-full items-start gap-2 rounded-md px-1.5 py-1.5 text-left hover:bg-card-muted">
                  <span className="mt-0.5">
                    <NodeGlyph type={other.type} verified={other.verified} />
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-[11px] text-muted", e.kind === "contradicts" && "font-medium text-danger")}>
                      {outgoing ? `${EDGE_LABEL[e.kind]} ${NODE_SINGULAR[other.type].toLowerCase()}` : `${NODE_SINGULAR[other.type]} that ${EDGE_INVERSE[e.kind]}`}
                    </span>
                    <span className="line-clamp-2 text-[13px] leading-snug text-ink">{other.label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[13px] text-muted">Not linked to anything shown. Link it from its own page to place it in the graph.</p>
      )}
    </div>
  );
}

function ConnectionsTable({ graph, byId }: { graph: Graph; byId: Map<string, GraphNode> }) {
  const linked = new Set(graph.edges.flatMap((e) => [e.source, e.target]));
  const loose = graph.nodes.filter((n) => !linked.has(n.id));
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-card">
      {graph.edges.length ? (
        <div className="scrollbar-thin max-h-[70vh] overflow-auto">
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">Links between items in this workspace</caption>
            <thead className="sticky top-0 bg-card-muted text-[11.5px] uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">From</th>
                <th scope="col" className="px-3 py-2 font-medium">Link</th>
                <th scope="col" className="px-3 py-2 font-medium">To</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {graph.edges.map((e, i) => {
                const a = byId.get(e.source)!;
                const b = byId.get(e.target)!;
                return (
                  <tr key={i}>
                    <td className="px-3 py-2"><NodeCell n={a} /></td>
                    <td className={cn("whitespace-nowrap px-3 py-2 text-muted", e.kind === "contradicts" && "font-medium text-danger")}>{EDGE_LABEL[e.kind]}</td>
                    <td className="px-3 py-2"><NodeCell n={b} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-4 py-8 text-center text-[13.5px] text-muted">No links between the items shown.</p>
      )}
      {loose.length ? (
        <details className="border-t border-line px-3 py-2 text-[13px]">
          <summary className="cursor-pointer text-muted">{loose.length} unlinked {loose.length === 1 ? "item" : "items"}</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {loose.map((n) => (
              <li key={n.id}><NodeCell n={n} /></li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function NodeCell({ n }: { n: GraphNode }) {
  return (
    <Link href={n.href} className="flex items-start gap-2 hover:text-primary">
      <span className="mt-0.5"><NodeGlyph type={n.type} verified={n.verified} /></span>
      <span className="min-w-0">
        <span className="block text-[11px] text-muted">{NODE_SINGULAR[n.type]}</span>
        <span className="line-clamp-2 leading-snug">{n.label}</span>
      </span>
    </Link>
  );
}
