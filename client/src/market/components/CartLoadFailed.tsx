import { WifiOff } from "lucide-react";
import { MarketEmptyState } from "../MarketEmptyState";
import { refreshCart, useMarketCartFailed } from "../market-cart";
import { Button } from "@/components/ui/button";

export { useMarketCartFailed };

/** The cart could not be read and there is none to show: say so, with a retry, not a spinner. */
export function CartLoadFailed() {
  return (
    <MarketEmptyState
      icon={WifiOff}
      title="تعذّر تحميل السلة"
      body="تحقّق من الاتصال ثم أعد المحاولة."
      action={
        <Button variant="text" type="button" onClick={() => void refreshCart()}>
          أعد المحاولة
        </Button>
      }
      testId="market-cart"
    />
  );
}
