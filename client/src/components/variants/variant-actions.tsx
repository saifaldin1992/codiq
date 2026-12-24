import { PackageMinus, Pencil, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { useMay } from "@/lib/may";

/** ق-493 — what may be done with one option of a product, each act for whoever may do it. */
export function VariantActions(props: {
  variant: { isActive: boolean; isDefault: boolean };
  busy: boolean;
  onEdit: () => void;
  onStock: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { variant, busy } = props;
  const may = useMay();
  const mayChange = may("catalog.products.update");
  const look = { type: "button", variant: "outline", size: "sm" } as const;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {mayChange ? (
        <Button {...look} disabled={busy} onClick={props.onEdit}>
          <Pencil className="ml-1 h-3.5 w-3.5" />
          {t("variantActs.edit")}
        </Button>
      ) : null}
      {may("inventory.update") ? (
        <Button {...look} disabled={busy} onClick={props.onStock}>
          <PackageMinus className="ml-1 h-3.5 w-3.5" />
          {t("variantActs.stock")}
        </Button>
      ) : null}
      {mayChange ? (
        <Button {...look} disabled={busy} onClick={props.onToggle}>
          <Power className="ml-1 h-3.5 w-3.5" />
          {t(variant.isActive ? "variantActs.pause" : "variantActs.resume")}
        </Button>
      ) : null}
      {may("catalog.products.delete") ? (
        <Button
          {...look}
          disabled={busy || variant.isDefault}
          title={variant.isDefault ? t("variantActs.defaultStays") : undefined}
          className="border-codiq-danger-border text-codiq-danger-hover hover:bg-codiq-danger-soft"
          onClick={props.onRemove}
        >
          <Trash2 className="ml-1 h-3.5 w-3.5" />
          {t("variantActs.remove")}
        </Button>
      ) : null}
    </div>
  );
}
