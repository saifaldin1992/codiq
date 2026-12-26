/** ق-531 — the product in a search engine: what the merchant writes, or its own name and words. */
import { useId } from "react";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { type NewProduct, readPrices } from "./new-product";
import { Input } from "./shared";

type Seo = Pick<NewProduct, "seoTitle" | "seoDescription">;
type Words = Seo & Pick<NewProduct, "name" | "description" | "priceIqd" | "finalIqd">;
type Props = { base: string; words: Words; set: (change: Partial<Seo>) => void };
const NAME_MAX = 70;
const TEXT_MAX = 160;

/** As storefront-seo.service.ts writes the page's head. */
function shownIn(words: Words) {
  const name = words.name.trim() || t("productForm.previewName");
  const price = iqd(readPrices(words).now ?? 0);
  return {
    title: words.seoTitle.trim() || t("google.own", { name }),
    text:
      words.seoDescription.trim() ||
      t("google.ownText", { price, text: words.description.trim() || name }),
  };
}

export function GoogleBoxes({ base, words, set }: Props) {
  const id = useId();
  const { title, text } = shownIn(words);
  const store = decodeURIComponent(/stores\/([^/]+)/.exec(base)?.[1] ?? "");
  return (
    <>
      <h2 className="font-bold text-codiq-text">{t("google.title")}</h2>
      <div
        data-testid="google-preview"
        className="space-y-1 rounded-2xl border border-codiq-border p-4 leading-7"
      >
        <span dir="ltr" className="block text-end text-xs text-codiq-text-muted">
          {`${window.location.host} › ${store}`}
        </span>
        <strong className="block break-words text-codiq-accent">{title}</strong>
        <span className="line-clamp-3 break-words text-sm text-codiq-text-secondary">{text}</span>
      </div>
      <Input
        label={t("google.name")}
        maxLength={NAME_MAX}
        placeholder={words.name}
        value={words.seoTitle}
        onChange={(event) => set({ seoTitle: event.target.value })}
      />
      <label htmlFor={id} className="block text-xs font-bold text-codiq-text-secondary">
        <span className="mb-1.5 block">{t("google.text")}</span>
        <TextAreaField
          id={id}
          rows={2}
          maxLength={TEXT_MAX}
          value={words.seoDescription}
          onChange={(event) => set({ seoDescription: event.target.value })}
        />
      </label>
      <p className="text-xs leading-6 text-codiq-text-muted">{t("google.hint")}</p>
    </>
  );
}

export function GoogleCard(props: Props) {
  return (
    <Card className="space-y-4">
      <GoogleBoxes {...props} />
    </Card>
  );
}
