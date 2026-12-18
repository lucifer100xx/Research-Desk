import type { NodeType } from "@/lib/graph";

/** Colour carries the three main types; shape carries every type, so identity never rests on colour alone. */
export const NODE_FILL: Record<NodeType, string> = {
  question: "var(--graph-question)",
  source: "var(--graph-source)",
  finding: "var(--graph-finding)",
  note: "var(--muted)",
  task: "var(--muted)",
  gap: "var(--muted)",
};

export const BASE_RADIUS: Record<NodeType, number> = { question: 10, finding: 7.5, source: 7, note: 5.5, task: 6, gap: 6.5 };

/** Draws a node's shape centred on 0,0. */
export function NodeShape({ type, r, verified, strokeWidth = 2 }: { type: NodeType; r: number; verified?: boolean; strokeWidth?: number }) {
  const fill = NODE_FILL[type];
  const ring = { stroke: "var(--card)", strokeWidth } as const;
  switch (type) {
    case "question":
      return <rect x={-r} y={-r} width={r * 2} height={r * 2} rx={3} fill={fill} {...ring} />;
    case "source":
      return <rect x={-r * 0.9} y={-r * 0.9} width={r * 1.8} height={r * 1.8} rx={1.5} fill={fill} {...ring} />;
    case "finding":
      return (
        <>
          {verified ? <circle r={r + 3} fill="none" stroke={fill} strokeWidth={1.5} /> : null}
          <circle r={r} fill={fill} {...ring} />
        </>
      );
    case "note":
      return <circle r={r} fill="var(--card)" stroke={fill} strokeWidth={2} />;
    case "task": {
      const h = r * 1.15;
      return <path d={`M0,${-h} L${h},${h * 0.8} L${-h},${h * 0.8} Z`} fill={fill} {...ring} strokeLinejoin="round" />;
    }
    case "gap":
      return <path d={`M0,${-r * 1.2} L${r * 1.2},0 L0,${r * 1.2} L${-r * 1.2},0 Z`} fill="var(--card)" stroke={fill} strokeWidth={2} strokeDasharray="3 2" />;
  }
}

/** A small standalone icon for legends and lists. */
export function NodeGlyph({ type, size = 14, verified }: { type: NodeType; size?: number; verified?: boolean }) {
  const r = type === "question" ? 4.6 : type === "finding" && verified ? 4 : 5;
  return (
    <svg width={size} height={size} viewBox="-8 -8 16 16" aria-hidden className="shrink-0">
      <NodeShape type={type} r={r} verified={verified} strokeWidth={0} />
    </svg>
  );
}
