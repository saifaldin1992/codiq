/**
 * ق-283 — the day/night switch: one button that steps نهاري → ليلي → حسب الجهاز. Its name says
 * the current choice, so a screen reader hears what a tap will change.
 */
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeChoice } from "@/contexts/ThemeContext";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NEXT: Record<ThemeChoice, ThemeChoice> = { light: "dark", dark: "system", system: "light" };
const ICON = { light: Sun, dark: Moon, system: Monitor };

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { choice, choose } = useTheme();
  const Icon = ICON[choice];
  return (
    <Button
      variant="outline"
      size="icon-sm"
      type="button"
      data-testid="theme-toggle"
      onClick={() => choose(NEXT[choice])}
      aria-label={t("theme.toggle", { current: t(`theme.${choice}`) })}
      title={t(`theme.${choice}`)}
      className={cn("rounded-xl text-codiq-text-secondary", className)}
    >
      <Icon className="h-4 w-4" />
    </Button>
  );
}
