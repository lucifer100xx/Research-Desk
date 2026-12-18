/**
 * Knowledge graph model. Every node and edge comes from a link someone made in the
 * workspace (a finding citing a source, a task tied to a question…). Nothing is inferred.
 */

export const NODE_TYPES = ["question", "finding", "source", "note", "task", "gap"] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const NODE_LABEL: Record<NodeType, string> = {
  question: "Research questions",
  finding: "Findings",
  source: "Sources",
  note: "Notes",
  task: "Tasks",
  gap: "Research gaps",
};

export const NODE_SINGULAR: Record<NodeType, string> = {
  question: "Research question",
  finding: "Finding",
  source: "Source",
  note: "Note",
  task: "Task",
  gap: "Research gap",
};

export type EdgeKind = "answers" | "supports" | "contradicts" | "addresses" | "advances" | "about" | "uses" | "gap";

/** How a link reads from its source ("Supports …"). */
export const EDGE_LABEL: Record<EdgeKind, string> = {
  answers: "Answers",
  supports: "Supports",
  contradicts: "Contradicts",
  addresses: "Collected for",
  advances: "Works toward",
  about: "About",
  uses: "Uses",
  gap: "Gap related to",
};

/** How a link reads from its target ("Source that … this"). */
export const EDGE_INVERSE: Record<EdgeKind, string> = {
  answers: "answers this",
  supports: "supports this",
  contradicts: "contradicts this",
  addresses: "was collected for this",
  advances: "works toward this",
  about: "is about this",
  uses: "uses this",
  gap: "is a gap related to this",
};

export type GraphNode = {
  id: string;
  type: NodeType;
  label: string;
  href: string;
  /** Short status word, as shown elsewhere in the app. */
  status?: string;
  verified?: boolean;
};

export type GraphEdge = { source: string; target: string; kind: EdgeKind };

export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

export type GraphRows = {
  questions: { id: string; question: string }[];
  findings: { id: string; title: string; status: string }[];
  resources: { id: string; title: string; review_status: string; research_question_id: string | null }[];
  notes: { id: string; title: string; resource_id: string | null }[];
  tasks: { id: string; title: string; status: string; research_question_id: string | null }[];
  gaps: { id: string; title: string; status: string; research_question_id: string | null; resource_ids: string[] }[];
  findingQuestions: { finding_id: string; question_id: string }[];
  findingSources: { finding_id: string; resource_id: string | null; note_id: string | null; kind: string }[];
  taskResources: { task_id: string; resource_id: string }[];
};

const nid = (type: NodeType, id: string) => `${type}:${id}`;

/**
 * Builds the graph from rows the viewer is allowed to read. An edge is only kept when
 * both ends are present, so a link to something hidden (a private note, a deleted
 * source) never reveals that it exists.
 */
export function buildGraph(base: string, rows: GraphRows): Graph {
  const nodes = new Map<string, GraphNode>();
  const add = (n: GraphNode) => nodes.set(n.id, n);

  for (const q of rows.questions)
    add({ id: nid("question", q.id), type: "question", label: q.question, href: `${base}/findings?question=${q.id}` });
  for (const f of rows.findings)
    add({ id: nid("finding", f.id), type: "finding", label: f.title, href: `${base}/findings/${f.id}`, status: f.status, verified: f.status === "verified" });
  for (const r of rows.resources)
    add({ id: nid("source", r.id), type: "source", label: r.title, href: `${base}/library/${r.id}`, status: r.review_status, verified: r.review_status === "verified" });
  for (const n of rows.notes) add({ id: nid("note", n.id), type: "note", label: n.title || "Untitled note", href: `${base}/notes/${n.id}` });
  for (const t of rows.tasks) add({ id: nid("task", t.id), type: "task", label: t.title, href: `${base}/tasks/${t.id}`, status: t.status });
  for (const g of rows.gaps) add({ id: nid("gap", g.id), type: "gap", label: g.title, href: `${base}/literature?view=gaps`, status: g.status });

  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  const link = (source: string, target: string, kind: EdgeKind) => {
    if (source === target || !nodes.has(source) || !nodes.has(target)) return;
    const key = `${source}|${target}|${kind}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ source, target, kind });
  };

  for (const fq of rows.findingQuestions) link(nid("finding", fq.finding_id), nid("question", fq.question_id), "answers");
  for (const fs of rows.findingSources) {
    const kind = fs.kind === "contradicting" ? "contradicts" : "supports";
    if (fs.resource_id) link(nid("source", fs.resource_id), nid("finding", fs.finding_id), kind);
    if (fs.note_id) link(nid("note", fs.note_id), nid("finding", fs.finding_id), kind);
  }
  for (const r of rows.resources) if (r.research_question_id) link(nid("source", r.id), nid("question", r.research_question_id), "addresses");
  for (const n of rows.notes) if (n.resource_id) link(nid("note", n.id), nid("source", n.resource_id), "about");
  for (const t of rows.tasks) if (t.research_question_id) link(nid("task", t.id), nid("question", t.research_question_id), "advances");
  for (const tr of rows.taskResources) link(nid("task", tr.task_id), nid("source", tr.resource_id), "uses");
  for (const g of rows.gaps) {
    if (g.research_question_id) link(nid("gap", g.id), nid("question", g.research_question_id), "gap");
    for (const r of g.resource_ids) link(nid("gap", g.id), nid("source", r), "gap");
  }

  return { nodes: [...nodes.values()], edges };
}

/** Degree per node id. */
export function degrees(g: Graph): Map<string, number> {
  const d = new Map<string, number>(g.nodes.map((n) => [n.id, 0]));
  for (const e of g.edges) {
    d.set(e.source, (d.get(e.source) ?? 0) + 1);
    d.set(e.target, (d.get(e.target) ?? 0) + 1);
  }
  return d;
}

/** Keeps the chosen node types, optionally only connected nodes, optionally the neighbourhood of one node. */
export function filterGraph(
  g: Graph,
  opts: { types: ReadonlySet<NodeType>; connectedOnly?: boolean; focus?: string | null; depth?: number },
): Graph {
  let nodes = g.nodes.filter((n) => opts.types.has(n.type));
  let ids = new Set(nodes.map((n) => n.id));
  let edges = g.edges.filter((e) => ids.has(e.source) && ids.has(e.target));

  if (opts.focus && ids.has(opts.focus)) {
    const keep = new Set([opts.focus]);
    let frontier = [opts.focus];
    for (let i = 0; i < (opts.depth ?? 1); i++) {
      const next: string[] = [];
      for (const e of edges) {
        for (const [a, b] of [[e.source, e.target], [e.target, e.source]] as const) {
          if (frontier.includes(a) && !keep.has(b)) {
            keep.add(b);
            next.push(b);
          }
        }
      }
      frontier = next;
    }
    nodes = nodes.filter((n) => keep.has(n.id));
    ids = keep;
    edges = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  }

  if (opts.connectedOnly) {
    const linked = new Set(edges.flatMap((e) => [e.source, e.target]));
    nodes = nodes.filter((n) => linked.has(n.id) || n.id === opts.focus);
  }
  return { nodes, edges };
}
