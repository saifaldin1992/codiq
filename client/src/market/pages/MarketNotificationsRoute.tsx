/** ق-322 — «الإشعارات» in the market, with the phone-notifications switch under the list. */
import { PushCard } from "@/components/push/PushCard";
import type { PushPlace } from "@/lib/push";
import { accountCall, useShopper } from "../market-shopper";
import { MarketNotificationsPage } from "./MarketHelpPages";

const MARKET_PUSH: PushPlace = {
  scope: "/market/",
  api: "/api/market/push/subscription",
  call: accountCall,
};

export function MarketNotificationsRoute() {
  const { shopper } = useShopper();
  return (
    <div className="space-y-4">
      <MarketNotificationsPage />
      {shopper ? <PushCard place={MARKET_PUSH} tone="market" /> : null}
    </div>
  );
}
