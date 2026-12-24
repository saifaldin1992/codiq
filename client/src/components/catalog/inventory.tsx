/** «المخزون»: the returned goods waiting for a decision, and what is out of stock or near it. */
import { ReturnInspectionCard } from "@/components/ReturnInspectionCard";
import { ReturnInspectionHistory } from "@/components/ReturnInspectionHistory";
import { VariantInventoryPanel } from "@/components/VariantManager";
import { t } from "@/i18n";
import type { Product } from "./shared";

export function InventorySection(props: {
  storeSlug: string;
  base: string;
  low: Product[];
  refresh: (quiet: boolean) => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      {/* RI-1: the returns-inspection queue lives on the INVENTORY screen — the goods decision
          is inventory authority; staff gating rides the screen's own inventory.update. */}
      <ReturnInspectionCard storeSlug={props.storeSlug} />
      <ReturnInspectionHistory storeSlug={props.storeSlug} />
      {props.low.map((product) => (
        <VariantInventoryPanel
          key={product.id}
          base={props.base}
          product={{ id: product.id, name: product.name, variants: product.variants ?? [] }}
          onChanged={() => void props.refresh(true)}
        />
      ))}
      {props.low.length ? null : (
        <p className="rounded-[24px] bg-codiq-success-soft p-6 text-sm text-codiq-success">
          {t("catalog.nothingLow")}
        </p>
      )}
    </div>
  );
}
