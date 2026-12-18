export type Locale = "en" | "bn";
export const LOCALES: { value: Locale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "bn", label: "বাংলা (Bengali)" },
];

const en = {
  workspace: "Workspace",
  library: "Library",
  tasks: "Tasks",
  team: "Team",
  overview: "Overview",
  researchLibrary: "Research Library",
  researchNotes: "Research Notes",
  literatureReview: "Literature Review",
  findings: "Findings",
  knowledgeGraph: "Knowledge Graph",
  datasets: "Datasets",
  citations: "Citations",
  teamMembers: "Team Members",
  discussions: "Discussions",
  timeline: "Timeline",
  reports: "Reports",
  settings: "Settings",
  starred: "Starred",
  folders: "Folders",
  search: "Search resources, notes…",
  notifications: "Notifications",
  home: "Home",
  more: "More",
  addResource: "Add resource",
  signOut: "Sign out",
  profile: "Profile & account",
  allWorkspaces: "All workspaces",
  newWorkspace: "New workspace",
  supervisorPanel: "Supervisor panel",
};

export type Dictionary = typeof en;

const bn: Dictionary = {
  workspace: "ওয়ার্কস্পেস",
  library: "লাইব্রেরি",
  tasks: "কাজ",
  team: "দল",
  overview: "সারসংক্ষেপ",
  researchLibrary: "গবেষণা লাইব্রেরি",
  researchNotes: "গবেষণা নোট",
  literatureReview: "সাহিত্য পর্যালোচনা",
  findings: "ফলাফল",
  knowledgeGraph: "জ্ঞান মানচিত্র",
  datasets: "ডেটাসেট",
  citations: "উদ্ধৃতি",
  teamMembers: "দলের সদস্য",
  discussions: "আলোচনা",
  timeline: "সময়রেখা",
  reports: "রিপোর্ট",
  settings: "সেটিংস",
  starred: "তারকাচিহ্নিত",
  folders: "ফোল্ডার",
  search: "রিসোর্স, নোট খুঁজুন…",
  notifications: "বিজ্ঞপ্তি",
  home: "হোম",
  more: "আরও",
  addResource: "রিসোর্স যোগ করুন",
  signOut: "সাইন আউট",
  profile: "প্রোফাইল ও অ্যাকাউন্ট",
  allWorkspaces: "সব ওয়ার্কস্পেস",
  newWorkspace: "নতুন ওয়ার্কস্পেস",
  supervisorPanel: "সুপারভাইজার প্যানেল",
};

export const DICTIONARIES: Record<Locale, Dictionary> = { en, bn };

export function getDictionary(locale: string | undefined | null): Dictionary {
  return DICTIONARIES[(locale as Locale) ?? "en"] ?? en;
}
