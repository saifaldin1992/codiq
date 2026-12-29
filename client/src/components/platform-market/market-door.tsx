/**
 * ق-545, ق-564 — for the owner: the market is hidden, how many verified stores are in it, and the
 * button that opens it once there are enough.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { dashboardApi } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { t } from "@/i18n";

type Door = { open: boolean; ready: boolean; verifiedStores: number; storesToOpen: number };

export function MarketDoor() {
  const { view, setView } = usePanelRead<Door>("/api/platform/market/door");
  const [failure, setFailure] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const { busy, act } = useAct(setFailure);
  const open = async () => {
    if (!(await askFirst("openMarket"))) return;
    setFailure(null);
    const door = "/api/platform/market/door/open";
    const done = await act(async () => setView(await dashboardApi<Door>(door, { method: "POST" })));
    setOpened(done);
  };
  if (opened)
    return (
      <Notice tone="success" testId="platform-market-opened">
        {t("platformMarket.opened")}
      </Notice>
    );
  if (!view || view.open) return null;
  return (
    <div className="space-y-2">
      <Notice tone="warning" testId="platform-market-hidden">
        {t(view.ready ? "platformMarket.ready" : "platformMarket.hidden", {
          count: num(view.verifiedStores),
          needed: num(view.storesToOpen),
        })}
      </Notice>
      {view.ready ? (
        <Button disabled={busy} onClick={() => void open()} data-testid="platform-market-open">
          {t("platformMarket.open")}
        </Button>
      ) : null}
      <Notice tone="danger">{failure}</Notice>
    </div>
  );
}
