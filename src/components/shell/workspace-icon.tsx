import {
  BookOpen, GraduationCap, FlaskConical, BarChart3, Shield, Leaf, Globe, Brain, Scale, Landmark, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = {
  "book-open": BookOpen, "graduation-cap": GraduationCap, "flask-conical": FlaskConical, "bar-chart-3": BarChart3,
  shield: Shield, leaf: Leaf, globe: Globe, brain: Brain, scale: Scale, landmark: Landmark,
};

const colors: Record<string, string> = {
  sage: "bg-sage-soft text-sage-ink",
  peach: "bg-peach-soft text-peach-ink",
  lavender: "bg-lavender-soft text-lavender-ink",
  terracotta: "bg-primary-soft text-primary",
  sand: "bg-card-muted text-heading",
};

export function WorkspaceIcon({ icon, color, size = 32, className }: { icon?: string | null; color?: string | null; size?: number; className?: string }) {
  const Icon = icons[icon ?? "book-open"] ?? BookOpen;
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-lg", colors[color ?? "sage"] ?? colors.sage, className)}
      style={{ width: size, height: size }}
    >
      <Icon style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={1.6} />
    </span>
  );
}
