/**
 * ق-283 — the day/night switch: one button that steps نهاري → ليلي → حسب الجهاز. Its name says
 * the current choice, so a screen reader hears what a tap will change.
 */
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeChoice } from "@/contexts/ThemeContext";
import { t } from "@/i18n";

const NEXT: Record<ThemeChoice, ThemeChoice> = { light: "dark", dark: "system", system: "light" };
const ICON = { light: Sun, dark: Moon, system: Monitor };

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { choice, choose } = useTheme();
  const Icon = ICON[choice];
  return (
    <button
      type="button"
      data-testid="theme-toggle"
      onClick={() => choose(NEXT[choice])}
      aria-label={t("theme.toggle", { current: t(`theme.${choice}`) })}
      title={t(`theme.${choice}`)}
      className={`grid h-9 w-9 place-items-center rounded-xl border border-codiq-border bg-codiq-surface text-codiq-text-secondary transition-colors hover:text-codiq-accent ${className}`}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
