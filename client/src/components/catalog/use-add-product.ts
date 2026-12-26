/**
 * ق-478 — saving a new product in one press: the product, then its pictures, then «نشر» when it
 * was asked for, so no shopper meets it before its pictures. What was typed stays on the screen
 * until all of it is saved, and the next press goes on from the step that failed.
 */
import { useRef, useState } from "react";
import { type AttributeGroup, cleanAttributes } from "@/components/AttributesEditor";
import { askFirst } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { useLeaveWarning } from "@/lib/leave-warning";
import { notifyDone } from "@/lib/notify";
import { refusePictures, uploadPictures } from "@/lib/product-pictures";
import { requireWhole } from "@/lib/whole-number";
import type { Product } from "./shared";

const EMPTY = {
  sku: "",
  name: "",
  description: "",
  priceIqd: "",
  stockQuantity: "0",
  lowStockThreshold: "0",
  categoryId: "",
  requiresPrescription: false,
  attributes: [] as AttributeGroup[],
};
export type NewProduct = typeof EMPTY;

/** The request; a number box left empty is refused by its name, never sent as zero. */
const bodyOf = (form: NewProduct) => ({
  ...form,
  priceIqd: requireWhole(form.priceIqd, t("productForm.price")),
  stockQuantity: requireWhole(form.stockQuantity, t("productForm.stock")),
  lowStockThreshold: requireWhole(form.lowStockThreshold, t("productForm.threshold")),
  categoryId: form.categoryId || null,
  attributes: cleanAttributes(form.attributes),
});

/** Zero as he wrote it; an empty box is refused by its name when it is sent. */
const isZero = (price: string) => price.trim() !== "" && Number(price) === 0;

/** One key for one content: the same form sent again is the same product to the server. */
function useAttemptKey() {
  const last = useRef({ body: "", key: "" });
  return (body: string) => {
    if (last.current.body !== body) last.current = { body, key: crypto.randomUUID() };
    return last.current.key;
  };
}

type Answer = { product: Product };
type Press = { base: string; form: NewProduct; files: File[]; saved: Product | null };

/**
 * Everything one press asks for, in order; `onProduct` hears of the product as soon as it
 * exists. A second press asks the server what the first one managed to save.
 */
async function sendProduct(
  { base, form, files, saved }: Press,
  publish: boolean,
  attemptKey: (body: string) => string,
  onProduct: (product: Product) => void
) {
  const create = () => {
    const body = bodyOf(form);
    const idempotencyKey = attemptKey(JSON.stringify(body));
    const isActive = publish && !files.length;
    return dashboardApi<Answer>(`${base}/products`, {
      method: "POST",
      body: JSON.stringify({ ...body, isActive, idempotencyKey }),
    });
  };
  const { product } = saved
    ? await dashboardApi<Answer>(`${base}/products/${saved.id}`)
    : await create();
  onProduct(product);
  const url = `${base}/products/${product.id}`;
  if (files.length && !product.images.length) await uploadPictures(`${url}/images`, files);
  if (publish && !product.isActive)
    await dashboardApi(url, { method: "PATCH", body: JSON.stringify({ isActive: true }) });
}

export function useAddProduct(base: string, onSaved: () => void) {
  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState<File[]>([]);
  const [saved, setSaved] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const attemptKey = useAttemptKey();
  useLeaveWarning(form !== EMPTY || files.length > 0);

  const reset = () => {
    setForm(EMPTY);
    setFiles([]);
    setSaved(null);
    setFailure(null);
  };

  async function save(publish: boolean) {
    const refusal = refusePictures(files);
    if (refusal) return setFailure(refusal);
    if (!saved && isZero(form.priceIqd) && !(await askFirst("zeroPrice", form.name))) return;
    setBusy(true);
    setFailure(null);
    let exists = saved !== null;
    try {
      await sendProduct({ base, form, files, saved }, publish, attemptKey, (product) => {
        exists = true;
        setSaved(product);
      });
      reset();
      notifyDone(t(publish ? "productForm.published" : "productForm.drafted"));
      onSaved();
    } catch (error) {
      const reason = failureText(error, t("productForm.failed"));
      setFailure(exists ? t("productForm.halfSaved", { reason }) : reason);
    } finally {
      setBusy(false);
    }
  }

  const set = (change: Partial<NewProduct>) => setForm({ ...form, ...change });
  return { form, set, files, setFiles, saved, busy, failure, save, reset };
}
