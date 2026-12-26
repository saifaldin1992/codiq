import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { TillDialog } from "./shared";
import type { TillView } from "./use-till";

/** ق-522 — the return's page needs a connection. */
export function NoReturnPanel({ till: { panel, closePanel, goReturn } }: { till: TillView }) {
  return (
    panel === "return" && (
      <TillDialog label={t("till.return")} panel="revoked" testId="till-return-offline">
        <h2 className="mb-2 text-lg font-bold">{t("till.return")}</h2>
        <p className="mb-6 text-sm leading-7 text-codiq-text-muted">{t("till.returnOffline")}</p>
        <div className="flex gap-2">
          <Button className="flex-1 font-bold" onClick={closePanel}>
            {t("till.back")}
          </Button>
          <Button variant="outline" className="flex-1 font-bold" onClick={goReturn}>
            {t("till.tryNow")}
          </Button>
        </div>
      </TillDialog>
    )
  );
}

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
