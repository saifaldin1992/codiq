import { WifiOff } from "lucide-react";
import { MarketEmptyState } from "../MarketEmptyState";
import { refreshCart, useMarketCartFailed } from "../market-cart";

export { useMarketCartFailed };

/** The cart could not be read and there is none to show: say so, with a retry, not a spinner. */
export function CartLoadFailed() {
  return (
    <MarketEmptyState
      icon={WifiOff}
      title="تعذّر تحميل السلة"
      body="تحقّق من الاتصال ثم أعد المحاولة."
      action={
        <button
          type="button"
          className="font-bold text-[var(--codiq-accent)]"
          onClick={() => void refreshCart()}
        >
          أعد المحاولة
        </button>
      }
      testId="market-cart"
    />
  );
}
