/**
 * The merchant's catalog — editor. Split verbatim from ProductCatalogManager.tsx (review batch
 * 7, ت-٥);
 * ProductCatalogManager.tsx re-exports what it always exported.
 */
import { DescriptionField } from "./description-field";
import { useState } from "react";
import { useLeaveWarning } from "@/lib/leave-warning";
import {
  type AttributeGroup,
  AttributesEditor,
  cleanAttributes,
} from "@/components/AttributesEditor";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { type Product, type Category, Input } from "./shared";

export function ProductEditor({
  product,
  categories,
  busy,
  onSave,
  onCancel,
}: {
  product: Product;
  categories: Category[];
  busy: boolean;
  onSave: (values: Record<string, unknown>) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description ?? "");
  const [priceIqd, setPriceIqd] = useState(String(product.priceIqd));
  const [quantity, setQuantity] = useState(String(product.stockQuantity));
  const [threshold, setThreshold] = useState(String(product.lowStockThreshold));
  const [categoryId, setCategoryId] = useState(product.category?.id ?? "");
  const [requiresPrescription, setRequiresPrescription] = useState(
    product.requiresPrescription === true
  );
  const [landingEnabled, setLandingEnabled] = useState(product.landingEnabled === true);
  const [attributes, setAttributes] = useState<AttributeGroup[]>(product.attributes ?? []);
  useLeaveWarning(
    name !== product.name ||
      description !== (product.description ?? "") ||
      priceIqd !== String(product.priceIqd) ||
      quantity !== String(product.stockQuantity) ||
      threshold !== String(product.lowStockThreshold) ||
      categoryId !== (product.category?.id ?? "") ||
      requiresPrescription !== (product.requiresPrescription === true) ||
      landingEnabled !== (product.landingEnabled === true) ||
      JSON.stringify(attributes) !== JSON.stringify(product.attributes ?? [])
  );
  return (
    <div className="mt-4 grid gap-3 rounded-2xl bg-codiq-surface-sunken p-4 sm:grid-cols-2">
      <Input label="الاسم" value={name} onChange={(event) => setName(event.target.value)} />
      <Input
        label="السعر"
        type="number"
        min="0"
        value={priceIqd}
        onChange={(event) => setPriceIqd(event.target.value)}
      />
      <Input
        label="الكمية"
        type="number"
        min="0"
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
      />
      <Input
        label="حد التنبيه"
        type="number"
        min="0"
        value={threshold}
        onChange={(event) => setThreshold(event.target.value)}
      />
      <div className="sm:col-span-2">
        <DescriptionField value={description} onChange={setDescription} rows={3} />
      </div>
      <label className="block text-right sm:col-span-2">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
          التصنيف
        </span>
        <select
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3.5 py-2.5 text-sm"
        >
          <option value="">بلا تصنيف</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      <div className="sm:col-span-2">
        <AttributesEditor value={attributes} onChange={setAttributes} />
      </div>
      <label className="flex items-center gap-2 text-right sm:col-span-2">
        <input
          type="checkbox"
          checked={requiresPrescription}
          onChange={(event) => setRequiresPrescription(event.target.checked)}
          className="h-4 w-4 accent-codiq-highlight"
        />
        <span className="text-xs font-bold text-codiq-highlight-strong">منتج بوصفة طبية</span>
      </label>
      <label className="flex items-center gap-2 text-right sm:col-span-2">
        <input
          type="checkbox"
          data-testid="product-landing-flag"
          checked={landingEnabled}
          onChange={(event) => setLandingEnabled(event.target.checked)}
          className="h-4 w-4 accent-codiq-accent"
        />
        <span className="text-xs font-bold text-codiq-text-secondary">
          {t("landing.product.flag")}
        </span>
        <span className="text-xs text-codiq-text-muted">{t("landing.product.flagHint")}</span>
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button
          disabled={busy}
          type="button"
          size="sm"
          onClick={() =>
            onSave({
              name,
              description,
              priceIqd: Number(priceIqd),
              stockQuantity: Number(quantity),
              lowStockThreshold: Number(threshold),
              categoryId: categoryId || null,
              requiresPrescription,
              landingEnabled,
              attributes: cleanAttributes(attributes),
            })
          }
        >
          حفظ
        </Button>
        <Button disabled={busy} type="button" variant="outline" size="sm" onClick={onCancel}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}
