/** The plan a visitor picked above the sign-up form, and a way to let it go. */
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function SelectedPlanBadge({ name, onClear }: { name: string; onClear: () => void }) {
  return (
    <Badge data-testid="selected-plan-chip" tone="accent" size="lg" className="mt-4">
      {t("home.selectedPlan", { name })}
      {/* The glyph stays small, but the hit area is 24×24 with a negative margin so the badge does
          not grow around it — a 16px target is unusable with a thumb. */}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={onClear}
        aria-label={t("home.clearPlan")}
        className="-my-1 -ms-1 size-6"
      >
        <X className="size-3.5" />
      </Button>
    </Badge>
  );
}
