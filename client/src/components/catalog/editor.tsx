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
import { askFirst } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { type Product, type Category, Input } from "./shared";
import { SelectField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { failureText } from "@/lib/dashboard-api";
import { useMay } from "@/lib/may";
import { requireWhole } from "@/lib/whole-number";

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
  onSave: (values: Record<string, unknown>) => Promise<string | null>;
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
  const [failure, setFailure] = useState<string | null>(null);
  /** A number box left empty is refused by its name: it was never a zero. */
  async function save() {
    try {
      const price = requireWhole(priceIqd, t("productForm.editPrice"));
      if (price === 0 && product.priceIqd !== 0 && !(await askFirst("zeroPrice", name))) return;
      const refused = await onSave({
        name,
        description,
        priceIqd: price,
        stockQuantity: requireWhole(quantity, t("productForm.editStock")),
        lowStockThreshold: requireWhole(threshold, t("productForm.editThreshold")),
        categoryId: categoryId || null,
        requiresPrescription,
        landingEnabled,
        attributes: cleanAttributes(attributes),
      });
      setFailure(refused);
    } catch (error) {
      setFailure(failureText(error));
    }
  }
  return (
    <div className="mt-4 grid gap-3 rounded-2xl bg-codiq-surface-sunken p-4 sm:grid-cols-2">
      <Input
        label={t("productForm.editName")}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <Input
        label={t("productForm.editPrice")}
        type="number"
        min="0"
        value={priceIqd}
        onChange={(event) => setPriceIqd(event.target.value)}
      />
      {useMay()("inventory.update") ? (
        <Input
          label={t("productForm.editStock")}
          type="number"
          min="0"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      ) : null}
      <Input
        label={t("productForm.editThreshold")}
        type="number"
        min="0"
        value={threshold}
        onChange={(event) => setThreshold(event.target.value)}
      />
      <div className="sm:col-span-2">
        <DescriptionField value={description} onChange={setDescription} rows={3} />
      </div>
      <label className="block text-right sm:col-span-2">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">التصنيف</span>
        <SelectField value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
          <option value="">بلا تصنيف</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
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
      <Notice tone="danger" size="sm" className="sm:col-span-2" testId="product-edit-failure">
        {failure}
      </Notice>
      <div className="flex gap-2 sm:col-span-2">
        <Button disabled={busy} type="button" size="sm" onClick={() => void save()}>
          حفظ
        </Button>
        <Button disabled={busy} type="button" variant="outline" size="sm" onClick={onCancel}>
          إلغاء
        </Button>
      </div>
    </div>
  );
}
