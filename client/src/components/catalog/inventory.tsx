/** «المخزون»: the returned goods waiting for a decision, and the stock of every size. */
import "@/i18n/for-store-desk";
import { ReturnInspectionCard } from "@/components/ReturnInspectionCard";
import { ReturnInspectionHistory } from "@/components/ReturnInspectionHistory";
import { StockTable } from "@/components/stock-table/StockTable";

/** `countPath`: where the count opens; the merchant's own dashboard unless given. */
export function InventorySection(props: { storeSlug: string; countPath?: string }) {
  const { storeSlug } = props;
  const own = `/merchant/stores/${storeSlug}/dashboard/products/count`;
  return (
    <div className="space-y-3">
      {/* RI-1: the returns-inspection queue lives on the INVENTORY screen — the goods decision
          is inventory authority; staff gating rides the screen's own inventory.update. */}
      <ReturnInspectionCard storeSlug={storeSlug} />
      <ReturnInspectionHistory storeSlug={storeSlug} />
      <StockTable storeSlug={storeSlug} countPath={props.countPath ?? own} />
    </div>
  );
}
