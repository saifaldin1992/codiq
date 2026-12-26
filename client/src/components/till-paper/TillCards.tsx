/** The till's own cards on the merchant's «الكاشير» screen: its days, then its receipt. */
import { DayClosesCard } from "./DayClosesCard";
import { ReceiptSettingsCard } from "./ReceiptSettingsCard";

export function TillCards({ storeSlug }: { storeSlug: string }) {
  return (
    <>
      <DayClosesCard storeSlug={storeSlug} />
      <ReceiptSettingsCard storeSlug={storeSlug} />
    </>
  );
}
