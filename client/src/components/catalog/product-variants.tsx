/**
 * ق-530 — the options of a saved product: its sizes and colours picked again and made in one
 * press, above the list where each option is changed by itself.
 */
import "@/i18n/for-add-product";
import { useState } from "react";
import { Wand2 } from "lucide-react";
import { VariantManager } from "@/components/VariantManager";
import type { ProductVariantRecord } from "@/components/variant-draft";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { LOCALE } from "@/lib/locale";
import { useMay } from "@/lib/may";
import { notifyDone } from "@/lib/notify";
import { combinationsBody, type Options, optionsFrom, rowsOf } from "./options/combinations";
import { CombinationList } from "./options/list";
import { PickOptions } from "./options/pick";
import { SavedLists } from "./options/saved-lists";
import type { Product } from "./shared";

type Props = { base: string; product: Product; onChanged: () => void };
type Answer = { variants: ProductVariantRecord[]; hidden: number; removed: number };

/** The ones he had and takes out are named before anything is saved. */
async function agreed(before: Options, after: Options) {
  const kept = new Set(rowsOf(after).map((row) => row.key));
  const gone = rowsOf(before).filter((row) => before.written[row.key] && !kept.has(row.key));
  if (!gone.length) return true;
  const names = new Intl.ListFormat(LOCALE).format(gone.map((row) => row.label));
  return askConfirm(t("options.goneAsk", { names }), {
    detail: t("options.goneDetail"),
    confirmLabel: t("options.save"),
  });
}

function OptionsAgain({ base, product, onChanged, onClose }: Props & { onClose: () => void }) {
  const [first] = useState(() => optionsFrom(product.variants ?? []));
  const [options, setOptions] = useState(first);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function save() {
    if (!(await agreed(first, options))) return;
    setBusy(true);
    try {
      const body = { combinations: combinationsBody(options, product.priceIqd) };
      const url = `${base}/products/${product.id}/options`;
      const answer = await dashboardApi<Answer>(url, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      notifyDone(t(answer.hidden ? "options.savedHidden" : "options.saved"));
      onChanged();
      onClose();
    } catch (error) {
      setFailure(failureText(error));
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 space-y-4 rounded-2xl bg-codiq-surface-sunken p-4">
      <SavedLists base={base} options={options} onChange={setOptions}>
        <PickOptions options={options} onChange={setOptions} />
      </SavedLists>
      <CombinationList options={options} onChange={setOptions} price={String(product.priceIqd)} />
      <Notice tone="danger">{failure}</Notice>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy || !rowsOf(options).length}
          data-testid="options-save"
          onClick={() => void save()}
        >
          {t("options.save")}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          {t("options.close")}
        </Button>
      </div>
    </div>
  );
}

export function ProductVariants(props: Props) {
  const { base, product, onChanged } = props;
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const mayChange = useMay()("catalog.products.update");
  const changed = () => {
    setRound(round + 1);
    onChanged();
  };
  return (
    <>
      {open ? (
        <OptionsAgain {...props} onChanged={changed} onClose={() => setOpen(false)} />
      ) : mayChange ? (
        <Button
          type="button"
          variant="outline"
          className="mt-4"
          data-testid={`options-open-${product.sku}`}
          onClick={() => setOpen(true)}
        >
          <Wand2 aria-hidden="true" />
          {t("options.open")}
        </Button>
      ) : null}
      <VariantManager
        key={round}
        base={base}
        productId={product.id}
        initial={product.variants}
        onChanged={onChanged}
      />
    </>
  );
}
