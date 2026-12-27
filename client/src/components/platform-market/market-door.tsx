/** ق-545 — for the owner: the market is hidden, and how many verified stores open it. */
import { Notice } from "@/components/ui/notice";
import { usePanelRead } from "@/hooks/usePanelRead";
import { num } from "@/lib/locale";
import { t } from "@/i18n";

type Door = { open: boolean; verifiedStores: number; storesToOpen: number };

export function MarketDoor() {
  const { view } = usePanelRead<Door>("/api/platform/market/door");
  if (!view || view.open) return null;
  return (
    <Notice tone="warning" testId="platform-market-hidden">
      {t("platformMarket.hidden", {
        count: num(view.verifiedStores),
        needed: num(view.storesToOpen),
      })}
    </Notice>
  );
}
