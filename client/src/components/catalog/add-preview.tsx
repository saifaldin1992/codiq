/** ق-530 — the product as a shopper will meet it, drawn from what is being typed. */
import { Shirt } from "lucide-react";
import { SwatchDot } from "@/components/variants/swatch";
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { wholeNumber } from "@/lib/whole-number";
import { usePreview } from "./image-crop";
import { type NewProduct, readPrices } from "./new-product";
import { countedPieces } from "./options/count-words";
import { piecesOf, rowsOf } from "./options/combinations";

function Picture({ file }: { file: File }) {
  return (
    <img src={usePreview(file)} alt="" loading="eager" className="h-full w-full object-cover" />
  );
}

export function ProductPreview({ form, files }: { form: NewProduct; files: File[] }) {
  const { now, before, percent } = readPrices(form);
  const { sizes, colours } = form.options;
  const pieces = rowsOf(form.options).length
    ? piecesOf(form.options)
    : (wholeNumber(form.stockQuantity) ?? 0);
  return (
    <div className="space-y-3" data-testid="product-form-preview">
      <h2 className="font-bold text-codiq-text">{t("productForm.preview")}</h2>
      <div className="relative grid aspect-[2/1] place-items-center overflow-hidden rounded-2xl bg-codiq-surface-sunken text-codiq-text-muted">
        {files[0] ? <Picture file={files[0]} /> : <Shirt className="h-14 w-14" aria-hidden />}
        {before !== null ? (
          <Badge tone="danger" className="absolute start-3 top-3">
            {t("productForm.off", { percent })}
          </Badge>
        ) : null}
      </div>
      <p className="font-bold text-codiq-text">{form.name || t("productForm.previewName")}</p>
      <p className="flex flex-wrap items-baseline gap-2">
        <strong className="text-xl text-codiq-text">{iqd(now ?? 0)}</strong>
        {before !== null ? <s className="text-sm text-codiq-text-muted">{iqd(before)}</s> : null}
      </p>
      {colours.length ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-codiq-text-secondary">
          {colours.map(({ name, swatch }) =>
            swatch ? <SwatchDot key={name} color={swatch} /> : <span key={name}>{name}</span>
          )}
        </p>
      ) : null}
      {sizes.length ? (
        <p className="flex flex-wrap gap-1.5">
          {sizes.map((size) => (
            <Badge key={size} tone="accent">
              {size}
            </Badge>
          ))}
        </p>
      ) : null}
      <p className="text-sm text-codiq-text-muted">
        {t("options.stocked", { pieces: countedPieces(pieces) })}
      </p>
    </div>
  );
}
