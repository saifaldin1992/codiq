/** ق-478 — choosing a product's pictures before they go up: the box, its limits, and the crop. */
import { ImagePlus } from "lucide-react";
import { t } from "@/i18n";
import { PICTURE_MB, PICTURE_TYPES, PICTURES_MAX } from "@/lib/product-pictures";
import { ChosenImages } from "./image-crop";

export function PicturePicker(props: {
  label: string;
  files: File[];
  onChange: (files: File[]) => void;
}) {
  return (
    <>
      <label className="block rounded-2xl border border-dashed border-codiq-border-strong bg-codiq-surface-sunken p-4 text-right">
        <span className="mb-2 flex items-center gap-2 text-sm font-bold text-codiq-text-secondary">
          <ImagePlus className="h-4 w-4" />
          {props.label}
        </span>
        <input
          type="file"
          accept={PICTURE_TYPES}
          multiple
          data-testid="product-pictures-input"
          onChange={(event) => {
            props.onChange([...props.files, ...Array.from(event.target.files ?? [])]);
            event.target.value = ""; // a phone picks one at a time; a dropped one may come back
          }}
          className="block w-full text-xs text-codiq-text-muted"
        />
        <span className="mt-2 block text-[11px] text-codiq-text-muted">
          {t("productForm.picturesLimit", { mb: PICTURE_MB, max: PICTURES_MAX })}
        </span>
      </label>
      <ChosenImages files={props.files} onChange={props.onChange} />
    </>
  );
}
