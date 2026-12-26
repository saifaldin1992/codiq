/** The merchant's «إضافة منتج» — split from manager.tsx (ق-478); the saving is use-add-product. */
import "@/i18n/for-add-product";
import type { FormEvent } from "react";
import { LoaderCircle, PackagePlus, Send } from "lucide-react";
import { AttributesEditor } from "@/components/AttributesEditor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/field";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { PriceCard } from "./add-price";
import { ProductPreview } from "./add-preview";
import { DescriptionField } from "./description-field";
import type { NewProduct } from "./new-product";
import { rowsOf } from "./options/combinations";
import { CombinationList } from "./options/list";
import { PickOptions } from "./options/pick";
import { SavedLists } from "./options/saved-lists";
import { PicturePicker } from "./picture-picker";
import { GoogleCard } from "./product-google";
import { SpecsCard } from "./product-specs";
import { type Category, Input } from "./shared";
import { useAddProduct } from "./use-add-product";

type Adding = ReturnType<typeof useAddProduct>;
type Box = "name" | "sku" | "stockQuantity" | "lowStockThreshold";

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

const boxOf = ({ form, set }: Adding, name: Box) => ({
  value: form[name],
  onChange: (event: { target: { value: string } }) =>
    set({ [name]: event.target.value } as Partial<NewProduct>),
});
const NUMBER = { type: "number", min: "0", required: true } as const;

function CategoryField({ adding, categories }: { adding: Adding; categories: Category[] }) {
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">
        {t("productForm.category")}
      </span>
      <SelectField
        value={adding.form.categoryId}
        onChange={(event) => adding.set({ categoryId: event.target.value })}
      >
        <option value="">{t("productForm.noCategory")}</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </SelectField>
    </label>
  );
}

function BasicsCard({ adding, categories }: { adding: Adding; categories: Category[] }) {
  return (
    <Card className="space-y-4">
      <h2 className="font-bold text-codiq-text">{t("productForm.basics")}</h2>
      <Input required label={t("productForm.name")} {...boxOf(adding, "name")} />
      <CategoryField adding={adding} categories={categories} />
      <DescriptionField
        value={adding.form.description}
        onChange={(description) => adding.set({ description })}
        rows={4}
      />
    </Card>
  );
}

function OptionsCard({ adding, base }: { adding: Adding; base: string }) {
  const { form, set } = adding;
  const change = (options: NewProduct["options"]) => set({ options });
  return (
    <Card className="space-y-4" data-testid="product-options">
      <div>
        <h2 className="font-bold text-codiq-text">{t("options.title")}</h2>
        <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{t("options.intro")}</p>
      </div>
      <SavedLists base={base} options={form.options} onChange={change}>
        <PickOptions options={form.options} onChange={change} />
      </SavedLists>
      <CombinationList
        options={form.options}
        onChange={change}
        price={form.finalIqd || form.priceIqd}
      />
      {rowsOf(form.options).length ? null : (
        <Input {...NUMBER} label={t("productForm.stock")} {...boxOf(adding, "stockQuantity")} />
      )}
    </Card>
  );
}

function MoreCard({ adding }: { adding: Adding }) {
  const { form, set } = adding;
  return (
    <Card className="space-y-4">
      <h2 className="font-bold text-codiq-text">{t("productForm.more")}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t("productForm.code")}
          placeholder={t("productForm.codeAuto")}
          maxLength={80}
          {...boxOf(adding, "sku")}
        />
        <Input
          {...NUMBER}
          label={t("productForm.threshold")}
          {...boxOf(adding, "lowStockThreshold")}
        />
      </div>
      <AttributesEditor value={form.attributes} onChange={(attributes) => set({ attributes })} />
      <PrescriptionBox adding={adding} />
    </Card>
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
  const adding = useAddProduct(props.base, props.categories, props.onSaved);
  const { form, set, files, setFiles, saved, failure, save } = adding;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(false);
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <Heading />
      <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0 space-y-5">
          <Card>
            <PicturePicker label={t("productForm.pictures")} files={files} onChange={setFiles} />
          </Card>
          {/* Saved already, a later step not yet: the rest is changed from its card. */}
          <fieldset disabled={saved !== null} className="min-w-0 space-y-5 disabled:opacity-60">
            <BasicsCard adding={adding} categories={props.categories} />
            <PriceCard form={form} set={set} />
            <OptionsCard adding={adding} base={props.base} />
            <SpecsCard form={form} set={set} categories={props.categories} />
            <GoogleCard base={props.base} words={form} set={set} />
            <MoreCard adding={adding} />
          </fieldset>
        </div>
        <Card className="space-y-4 lg:sticky lg:top-24">
          <ProductPreview form={form} files={files} />
          <Notice tone="danger" testId="product-form-failure">
            {failure}
          </Notice>
          <SaveButtons adding={adding} />
        </Card>
      </div>
    </form>
  );
}
