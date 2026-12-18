import { describe, expect, it } from "vitest";
import { buildGraph, degrees, filterGraph, NODE_TYPES, type GraphRows } from "@/lib/graph";

const rows = (over: Partial<GraphRows> = {}): GraphRows => ({
  questions: [{ id: "q1", question: "Does tutoring help?" }],
  findings: [
    { id: "f1", title: "Engagement rose", status: "verified" },
    { id: "f2", title: "Scores flat", status: "draft" },
  ],
  resources: [
    { id: "r1", title: "Pilot study", review_status: "verified", research_question_id: "q1" },
    { id: "r2", title: "Survey", review_status: "collected", research_question_id: null },
  ],
  notes: [{ id: "n1", title: "Reading notes", resource_id: "r1" }],
  tasks: [{ id: "t1", title: "Code interviews", status: "todo", research_question_id: "q1" }],
  gaps: [],
  findingQuestions: [{ finding_id: "f1", question_id: "q1" }],
  findingSources: [
    { finding_id: "f1", resource_id: "r1", note_id: null, kind: "supporting" },
    { finding_id: "f2", resource_id: "r1", note_id: null, kind: "contradicting" },
  ],
  taskResources: [{ task_id: "t1", resource_id: "r2" }],
  ...over,
});

describe("buildGraph", () => {
  it("turns real links into typed edges", () => {
    const g = buildGraph("/w/x", rows());
    expect(g.nodes).toHaveLength(7);
    const kinds = g.edges.map((e) => `${e.source}>${e.kind}>${e.target}`).sort();
    expect(kinds).toEqual(
      [
        "finding:f1>answers>question:q1",
        "source:r1>supports>finding:f1",
        "source:r1>contradicts>finding:f2",
        "source:r1>addresses>question:q1",
        "note:n1>about>source:r1",
        "task:t1>advances>question:q1",
        "task:t1>uses>source:r2",
      ].sort(),
    );
    expect(g.nodes.find((n) => n.id === "finding:f1")).toMatchObject({ verified: true, href: "/w/x/findings/f1" });
  });

  it("drops links to anything the viewer can't see", () => {
    // A finding cites a private note and a deleted source; neither row was returned.
    const g = buildGraph(
      "/w/x",
      rows({
        notes: [],
        findingSources: [
          { finding_id: "f1", resource_id: null, note_id: "hidden-note", kind: "supporting" },
          { finding_id: "f1", resource_id: "deleted-source", note_id: null, kind: "supporting" },
        ],
      }),
    );
    expect(g.edges.some((e) => e.source.includes("hidden") || e.source.includes("deleted"))).toBe(false);
    expect(g.nodes.some((n) => n.id.includes("hidden") || n.id.includes("deleted"))).toBe(false);
  });

  it("never duplicates an edge", () => {
    const g = buildGraph("/w/x", rows({ findingQuestions: [{ finding_id: "f1", question_id: "q1" }, { finding_id: "f1", question_id: "q1" }] }));
    expect(g.edges.filter((e) => e.kind === "answers")).toHaveLength(1);
  });
});

describe("filterGraph", () => {
  const g = buildGraph("/w/x", rows());
  const all = new Set(NODE_TYPES);

  it("hides unlinked items when asked", () => {
    const lonely = buildGraph("/w/x", rows({ resources: [...rows().resources, { id: "r3", title: "Alone", review_status: "collected", research_question_id: null }] }));
    expect(filterGraph(lonely, { types: all }).nodes.some((n) => n.id === "source:r3")).toBe(true);
    expect(filterGraph(lonely, { types: all, connectedOnly: true }).nodes.some((n) => n.id === "source:r3")).toBe(false);
  });

  it("removes edges whose ends are filtered out", () => {
    const f = filterGraph(g, { types: new Set(["question", "finding"] as const) });
    expect(f.edges.map((e) => e.kind)).toEqual(["answers"]);
  });

  it("focuses on a neighbourhood", () => {
    const one = filterGraph(g, { types: all, focus: "task:t1", depth: 1 });
    expect(one.nodes.map((n) => n.id).sort()).toEqual(["question:q1", "source:r2", "task:t1"]);
    const two = filterGraph(g, { types: all, focus: "task:t1", depth: 2 });
    expect(two.nodes.length).toBeGreaterThan(one.nodes.length);
  });

  it("counts degrees", () => {
    expect(degrees(g).get("source:r1")).toBe(4);
  });
});
