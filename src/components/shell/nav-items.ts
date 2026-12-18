import {
  BarChart3, BookOpenText, CalendarRange, Database, FileText, Home, Library, ListChecks, MessagesSquare,
  NotebookPen, Quote, Settings, Users, Lightbulb, Waypoints,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n";

export function workspaceNav(base: string, t: Dictionary) {
  return [
    { href: base, label: t.overview, icon: Home, exact: true },
    { href: `${base}/library`, label: t.researchLibrary, icon: Library },
    { href: `${base}/tasks`, label: t.tasks, icon: ListChecks },
    { href: `${base}/notes`, label: t.researchNotes, icon: NotebookPen },
    { href: `${base}/literature`, label: t.literatureReview, icon: BookOpenText },
    { href: `${base}/findings`, label: t.findings, icon: Lightbulb },
    { href: `${base}/graph`, label: t.knowledgeGraph, icon: Waypoints },
    { href: `${base}/datasets`, label: t.datasets, icon: Database },
    { href: `${base}/citations`, label: t.citations, icon: Quote },
    { href: `${base}/team`, label: t.teamMembers, icon: Users },
    { href: `${base}/discussions`, label: t.discussions, icon: MessagesSquare },
    { href: `${base}/timeline`, label: t.timeline, icon: CalendarRange },
    { href: `${base}/reports`, label: t.reports, icon: FileText },
    { href: `${base}/settings`, label: t.settings, icon: Settings },
  ];
}

export { BarChart3 };
