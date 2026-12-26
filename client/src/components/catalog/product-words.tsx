/** ق-531 — what a saved product says about itself, changed from its card: specs, groups, Google. */
import { useState } from "react";
import { filledSpecs } from "@shared/merchant/spec-kinds";
import { AttributesEditor, cleanAttributes } from "@/components/AttributesEditor";
import type { NewProduct } from "./new-product";
import { GoogleBoxes } from "./product-google";
import { boxesFor, SpecBoxes } from "./product-specs";
import type { Category, Product } from "./shared";

const wordsFrom = (product: Product) => ({
  attributes: product.attributes ?? [],
  specKind: "",
  specs: Object.fromEntries((product.specs ?? []).map(({ name, value }) => [name, value])),
  seoTitle: product.seoTitle ?? "",
  seoDescription: product.seoDescription ?? "",
});

export function useProductWords(product: Product, categories: Category[], categoryId: string) {
  const [first] = useState(() => wordsFrom(product));
  const [words, setWords] = useState(first);
  const form = { ...words, categoryId };
  return {
    form,
    categories,
    own: product.specs ?? [],
    set: (change: Partial<typeof words>) => setWords({ ...words, ...change }),
    changed: JSON.stringify(words) !== JSON.stringify(first),
    body: () => ({
      attributes: cleanAttributes(words.attributes),
      specs: filledSpecs(boxesFor(form, categories, product.specs), words.specs),
      seoTitle: words.seoTitle,
      seoDescription: words.seoDescription,
    }),
  };
}

export function ProductWords(props: {
  words: ReturnType<typeof useProductWords>;
  base: string;
  product: Pick<NewProduct, "name" | "description" | "priceIqd" | "finalIqd">;
}) {
  const { form, set, categories, own } = props.words;
  return (
    <div className="space-y-4 sm:col-span-2">
      <SpecBoxes form={form} set={set} categories={categories} own={own} />
      <AttributesEditor value={form.attributes} onChange={(attributes) => set({ attributes })} />
      <GoogleBoxes base={props.base} words={{ ...form, ...props.product }} set={set} />
    </div>
  );
}
