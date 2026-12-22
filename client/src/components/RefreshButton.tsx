/** ق-386 — «تحديث» at the head of a dashboard list; `iconOnly` where the words have no room. */
import { arSharedPieces as words } from "@/i18n/ar-shared-pieces";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function RefreshButton(props: {
  onClick: () => void;
  iconOnly?: boolean;
  testId?: string;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={props.onClick}
      aria-label={props.iconOnly ? t("fieldName.refresh") : undefined}
      className="text-codiq-text-secondary"
      data-testid={props.testId}
    >
      <RefreshCw className={props.iconOnly ? "h-4 w-4" : "ml-1 h-4 w-4"} />
      {props.iconOnly ? null : ` ${words.refresh}`}
    </Button>
  );
}
