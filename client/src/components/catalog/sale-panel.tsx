/**
 * Ideas study ك-4 — «خصم مجدول» on a product's card in «جميع المنتجات»: a percentage, a start and
 * an end. It saves on its own endpoint (like the brand and the cost beside it) and says what the
 * shopper will pay; when the end passes the price comes back by itself, nothing to undo.
 */
import { useState } from "react";
import { Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { fromBaghdadInput, toBaghdadInput } from "@/lib/baghdad-time";
import { dateTimeFormat, numberFormat } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";
import {
  deleteProductSale,
  putProductSale,
  salePrice,
  saleState,
  type ProductSale,
} from "@/lib/product-sale";
import { Notice } from "@/components/ui/notice";

const FIELD =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm";
const HOUR = 60 * 60 * 1000;

type Props = {
  /** The catalog's API base, `/api/merchant/stores/<slug>/catalog`. */
  base: string;
  product: { id: string; priceIqd: number; sale?: ProductSale | null };
};

function useSaleForm({ base, product }: Props) {
  const url = `${base}/products/${encodeURIComponent(product.id)}/sale`;
  const [sale, setSale] = useState(product.sale ?? null);
  const [percent, setPercent] = useState(String(sale?.percent ?? 10));
  const [startsAt, setStartsAt] = useState(
    toBaghdadInput(sale?.startsAt ?? new Date().toISOString())
  );
  const [endsAt, setEndsAt] = useState(
    toBaghdadInput(sale?.endsAt ?? new Date(Date.now() + 7 * 24 * HOUR).toISOString())
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async (change: () => Promise<{ product: { sale: ProductSale | null } }>) => {
    setBusy(true);
    setFailure(null);
    try {
      const saved = (await change()).product.sale;
      setSale(saved);
      notifyDone(t(saved ? "sale.saved" : "sale.cleared"));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("sale.failed"));
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(() =>
      putProductSale(url, {
        percent: Number(percent),
        startsAt: fromBaghdadInput(startsAt),
        endsAt: fromBaghdadInput(endsAt),
      })
    );
  const clear = () => run(() => deleteProductSale(url));
  const fields = { percent, setPercent, startsAt, setStartsAt, endsAt, setEndsAt };
  return { sale, fields, busy, failure, save, clear };
}

function SaleStatus({ sale }: { sale: ProductSale }) {
  const state = saleState(sale);
  const key =
    state === "running" ? "sale.running" : state === "scheduled" ? "sale.scheduled" : "sale.ended";
  return (
    <p
      data-testid="product-sale-state"
      data-state={state}
      className="text-xs font-bold text-codiq-accent"
    >
      {t(key, {
        percent: sale.percent,
        from: dateTimeFormat.format(new Date(sale.startsAt)),
        to: dateTimeFormat.format(new Date(sale.endsAt)),
      })}
    </p>
  );
}

const LABELS = { percent: "sale.percent", starts: "sale.starts", ends: "sale.ends" } as const;

function SaleInput(props: {
  id: keyof typeof LABELS;
  type?: "number";
  value: string;
  set: (value: string) => void;
}) {
  return (
    <label className="text-xs text-codiq-text-muted">
      {t(LABELS[props.id])}
      <input
        data-testid={`product-sale-${props.id}`}
        type={props.type ?? "datetime-local"}
        {...(props.type ? { min: 1, max: 90 } : {})}
        value={props.value}
        onChange={(event) => props.set(event.target.value)}
        className={FIELD}
      />
    </label>
  );
}

export function ProductSalePanel(props: Props) {
  const { sale, fields, busy, failure, save, clear } = useSaleForm(props);
  const percent = Number(fields.percent);
  const valid = Number.isInteger(percent) && percent >= 1 && percent <= 90;
  return (
    <section
      data-testid="product-sale"
      className="mt-3 space-y-2 rounded-2xl border border-codiq-border p-3"
    >
      <p className="flex items-center gap-1.5 text-xs font-bold text-codiq-text-secondary">
        <Percent className="h-3.5 w-3.5" aria-hidden="true" />
        {t("sale.title")}
      </p>
      {sale ? <SaleStatus sale={sale} /> : null}
      <div className="grid gap-2 sm:grid-cols-3">
        <SaleInput id="percent" type="number" value={fields.percent} set={fields.setPercent} />
        <SaleInput id="starts" value={fields.startsAt} set={fields.setStartsAt} />
        <SaleInput id="ends" value={fields.endsAt} set={fields.setEndsAt} />
      </div>
      {valid ? (
        <p className="text-xs text-codiq-text-muted">
          {t("sale.preview", {
            price: numberFormat.format(salePrice(props.product.priceIqd, percent)),
          })}
        </p>
      ) : null}
      {failure ? (
        <Notice tone="danger" size="sm">{failure}</Notice>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          className="rounded-xl"
          disabled={busy || !valid}
          data-testid="product-sale-save"
          onClick={() => void save()}
        >
          {t("sale.save")}
        </Button>
        {sale ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="rounded-xl"
            disabled={busy}
            data-testid="product-sale-clear"
            onClick={() => void clear()}
          >
            {t("sale.clear")}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
