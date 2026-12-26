/**
 * ق-478 — saving a new product in one press (send-product.ts says in what order). What was typed
 * stays on the screen until all of it is saved, and the next press goes on from the step that
 * failed.
 */
import { useRef, useState } from "react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { failureText } from "@/lib/dashboard-api";
import { useLeaveWarning } from "@/lib/leave-warning";
import { notifyDone } from "@/lib/notify";
import { refusePictures } from "@/lib/product-pictures";
import { EMPTY, type NewProduct } from "./new-product";
import { sendProduct } from "./send-product";
import type { Category, Product } from "./shared";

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

export function useAddProduct(base: string, categories: Category[], onSaved: () => void) {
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
      await sendProduct(
        { base, form, categories, files, saved },
        publish,
        attemptKey,
        (product) => {
          exists = true;
          setSaved(product);
        }
      );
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
