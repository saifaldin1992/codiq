/** The merchant's «إضافة منتج» — split from manager.tsx (ق-478); the saving is use-add-product. */
import type { FormEvent } from "react";
import { LoaderCircle, PackagePlus, Send } from "lucide-react";
import { AttributesEditor } from "@/components/AttributesEditor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/field";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { DescriptionField } from "./description-field";
import { PicturePicker } from "./picture-picker";
import { type Category, Input } from "./shared";
import { type NewProduct, useAddProduct } from "./use-add-product";

type Adding = ReturnType<typeof useAddProduct>;
type Box = "name" | "sku" | "priceIqd" | "stockQuantity" | "lowStockThreshold";

function Heading() {
  return (
    <div className="flex items-center gap-3">
      <IconTile icon={PackagePlus} />
      <div>
        <h2 className="font-bold text-codiq-text">{t("productForm.title")}</h2>
        <p className="text-xs text-codiq-text-muted">{t("productForm.intro")}</p>
      </div>
    </div>
  );
}

function MainBoxes({ adding, categories }: { adding: Adding; categories: Category[] }) {
  const { form, set } = adding;
  const box = (name: Box) => ({
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      set({ [name]: event.target.value } as Partial<NewProduct>),
  });
  const number = { type: "number", min: "0", required: true } as const;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input required label={t("productForm.name")} {...box("name")} />
      <Input
        label={t("productForm.code")}
        placeholder={t("productForm.codeAuto")}
        maxLength={80}
        {...box("sku")}
      />
      <Input {...number} label={t("productForm.price")} {...box("priceIqd")} />
      <Input {...number} label={t("productForm.stock")} {...box("stockQuantity")} />
      <Input {...number} label={t("productForm.threshold")} {...box("lowStockThreshold")} />
      <label className="block text-right">
        <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
          {t("productForm.category")}
        </span>
        <SelectField
          value={form.categoryId}
          onChange={(event) => set({ categoryId: event.target.value })}
        >
          <option value="">{t("productForm.noCategory")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </SelectField>
      </label>
    </div>
  );
}

function PrescriptionBox({ adding }: { adding: Adding }) {
  return (
    <label className="flex items-start gap-3 rounded-2xl border border-codiq-border-strong bg-codiq-surface-sunken p-4 text-right">
      <input
        type="checkbox"
        data-testid="product-requires-prescription"
        checked={adding.form.requiresPrescription}
        onChange={(event) => adding.set({ requiresPrescription: event.target.checked })}
        className="mt-1 h-4 w-4 accent-codiq-highlight"
      />
      <span>
        <strong className="block text-sm text-codiq-highlight-strong">
          {t("productForm.prescription")}
        </strong>
        <span className="mt-1 block text-xs leading-6 text-codiq-text-muted">
          {t("productForm.prescriptionHint")}
        </span>
      </span>
    </label>
  );
}

/** «احفظ وانشر» is pressed on purpose: Enter in a box saves a draft, never publishes. */
function SaveButtons({ adding }: { adding: Adding }) {
  const { busy, saved, save, reset } = adding;
  const Icon = busy ? LoaderCircle : Send;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        disabled={busy}
        data-testid="product-save-publish"
        onClick={(event) => {
          if (event.currentTarget.form?.reportValidity()) void save(true);
        }}
      >
        <Icon className={busy ? "animate-spin" : undefined} />
        {t("productForm.publish")}
      </Button>
      <Button type="submit" variant="outline" disabled={busy} data-testid="product-save-draft">
        {t("productForm.draft")}
      </Button>
      {saved ? (
        <Button type="button" variant="ghost" disabled={busy} onClick={reset}>
          {t("productForm.another")}
        </Button>
      ) : null}
    </div>
  );
}

export function AddProductForm(props: {
  base: string;
  categories: Category[];
  onSaved: () => void;
}) {
  const adding = useAddProduct(props.base, props.onSaved);
  const { form, set, files, setFiles, saved, failure, save } = adding;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(false);
  };
  return (
    <Card as="form" look="xl" onSubmit={submit} className="space-y-5">
      <Heading />
      {/* Saved already, its pictures not yet: the rest is changed from its card. */}
      <fieldset disabled={saved !== null} className="min-w-0 space-y-5 disabled:opacity-60">
        <MainBoxes adding={adding} categories={props.categories} />
        <DescriptionField
          value={form.description}
          onChange={(description) => set({ description })}
          rows={4}
        />
        <AttributesEditor value={form.attributes} onChange={(attributes) => set({ attributes })} />
        <PrescriptionBox adding={adding} />
      </fieldset>
      <PicturePicker label={t("productForm.pictures")} files={files} onChange={setFiles} />
      <Notice tone="danger" testId="product-form-failure">
        {failure}
      </Notice>
      <SaveButtons adding={adding} />
    </Card>
  );
}
