import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { TillDialog } from "./shared";
import type { TillView } from "./use-till";

/** ق-520 — the way out while a sale is still in the cart. */
export function LeavePanel({ till: { panel, closePanel, leave } }: { till: TillView }) {
  return (
    panel === "leave" && (
      <TillDialog label={t("till.leaveTitle")} panel="revoked">
        <h2 className="mb-2 text-lg font-bold">{t("till.leaveTitle")}</h2>
        <p className="mb-6 text-sm leading-7 text-codiq-text-muted">{t("till.leaveDetail")}</p>
        <div className="flex gap-2">
          <Button data-testid="till-stay" className="flex-1 font-bold" onClick={closePanel}>
            {t("till.stay")}
          </Button>
          <Button
            data-testid="till-leave"
            variant="outline"
            className="flex-1 font-bold"
            onClick={leave}
          >
            {t("till.leave")}
          </Button>
        </div>
      </TillDialog>
    )
  );
}
