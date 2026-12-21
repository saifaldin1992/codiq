/** The market's own «page not found» — inside the market frame, with a way back. */
import { Search } from "lucide-react";
import { MarketEmptyState } from "../MarketEmptyState";
import { MarketButtonLink } from "@/market/components/MarketButtonLink";

export function MarketNotFoundPage() {
  return (
    <MarketEmptyState
      testId="market-not-found"
      icon={Search}
      title="الصفحة غير موجودة"
      body="ربما تغيّر الرابط أو حُذفت الصفحة."
      action={
        <MarketButtonLink href="/">عودة للرئيسية</MarketButtonLink>
      }
    />
  );
}
