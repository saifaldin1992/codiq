import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { TillDialog } from "./shared";
import type { TillView } from "./use-till";

const NEEDS_NET = {
  return: ["till.return", "till.returnOffline"],
  close: ["till.close", "till.closeOffline"],
} as const;

/** ق-522, ق-523 — the return and the day's close need a connection. */
export function NoNetPanel({ till: { panel, closePanel, goTo } }: { till: TillView }) {
  if (!panel || panel === "leave") return null;
  const [title, why] = NEEDS_NET[panel];
  return (
    <TillDialog label={t(title)} panel="revoked" testId={`till-${panel}-offline`}>
      <h2 className="mb-2 text-lg font-bold">{t(title)}</h2>
      <p className="mb-6 text-sm leading-7 text-codiq-text-muted">{t(why)}</p>
      <div className="flex gap-2">
        <Button className="flex-1 font-bold" onClick={closePanel}>
          {t("till.back")}
        </Button>
        <Button variant="outline" className="flex-1 font-bold" onClick={() => goTo(panel)}>
          {t("till.tryNow")}
        </Button>
      </div>
    </TillDialog>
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
