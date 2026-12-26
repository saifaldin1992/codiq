/** «المخزون»: the returned goods waiting for a decision, and the stock of every size. */
import "@/i18n/for-store-desk";
import { ReturnInspectionCard } from "@/components/ReturnInspectionCard";
import { ReturnInspectionHistory } from "@/components/ReturnInspectionHistory";
import { StockTable } from "@/components/stock-table/StockTable";

export function InventorySection({ storeSlug }: { storeSlug: string }) {
  return (
    <div className="space-y-3">
      {/* RI-1: the returns-inspection queue lives on the INVENTORY screen — the goods decision
          is inventory authority; staff gating rides the screen's own inventory.update. */}
      <ReturnInspectionCard storeSlug={storeSlug} />
      <ReturnInspectionHistory storeSlug={storeSlug} />
      <StockTable storeSlug={storeSlug} />
    </div>
  );
}
