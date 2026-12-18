"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/components/i18n-provider";

type Theme = "light" | "dark" | "system";

export function applyTheme(theme: Theme) {
  localStorage.setItem("rd-theme", theme);
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read client-only storage after mount
    setTheme((localStorage.getItem("rd-theme") as Theme) || "system");
  }, []);
  return [theme, (t: Theme) => { setTheme(t); applyTheme(t); }] as const;
}

export function ThemeSwitcher({ onChange }: { onChange?: (t: Theme) => void }) {
  const [theme, setTheme] = useTheme();
  const { t } = useI18n();
  const options: { value: Theme; icon: typeof Sun; label: string }[] = [
    { value: "light", icon: Sun, label: t.shell.light },
    { value: "dark", icon: Moon, label: t.shell.dark },
    { value: "system", icon: Monitor, label: t.shell.system },
  ];
  return (
    <div role="radiogroup" aria-label={t.shell.theme} className="inline-flex rounded-lg border border-line bg-card-muted p-0.5">
      {options.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          onClick={() => { setTheme(value); onChange?.(value); }}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12.5px] text-muted",
            theme === value && "bg-card text-heading shadow-sm",
          )}
        >
          <Icon className="size-3.5" /> {label}
        </button>
      ))}
    </div>
  );
}
