/** A secret the server will never show again: the text, a warning, and a copy button. */
import { Copy } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { copyAndNotify } from "@/lib/notify";

export function OneTimeSecret({ secret, testId }: { secret: string; testId: string }) {
  return (
    <div
      className="space-y-2 rounded-xl border border-codiq-warning bg-codiq-warning-soft p-3"
      data-testid={testId}
    >
      <p className="text-sm font-bold text-codiq-text">{t("secretOnce.title")}</p>
      <code dir="ltr" className="block break-all text-xs text-codiq-text">
        {secret}
      </code>
      <p className="text-xs text-codiq-text-secondary">{t("secretOnce.warning")}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void copyAndNotify(secret, t("secretOnce.copied"))}
      >
        <Copy className="h-4 w-4" /> {t("secretOnce.copy")}
      </Button>
    </div>
  );
}
