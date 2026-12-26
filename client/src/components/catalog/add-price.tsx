/** ق-530 — a new product's price: written before and after a discount, and what a piece earns. */
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { useMay } from "@/lib/may";
import { wholeNumber } from "@/lib/whole-number";
import { type NewProduct, readPrices } from "./new-product";
import { Input } from "./shared";

type Props = { form: NewProduct; set: (change: Partial<NewProduct>) => void };
type Prices = Pick<NewProduct, "priceIqd" | "finalIqd">;
const NUMBER = { type: "number", min: "0", inputMode: "numeric" } as const;
const WELL = "rounded-2xl bg-codiq-surface-sunken px-4 py-3 text-sm leading-7";

function Seen({ form }: { form: Prices }) {
  const { now, before, percent, tooHigh } = readPrices(form);
  const says = () => {
    if (tooHigh) return t("price.finalHigh");
    if (now === null || before === null) return t("price.finalHint");
    return t("price.seen", { now: iqd(now), before: iqd(before), percent });
  };
  return (
    <p
      role="status"
      data-testid="price-seen"
      className={`${WELL} ${tooHigh ? "text-codiq-danger" : "text-codiq-text-secondary"}`}
    >
      {says()}
    </p>
  );
}

function CostBoxes({ form, set }: Props) {
  const cost = wholeNumber(form.costIqd);
  const { now } = readPrices(form);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        {...NUMBER}
        label={t("price.cost")}
        value={form.costIqd}
        onChange={(event) => set({ costIqd: event.target.value })}
      />
      <div className={WELL}>
        <span className="block text-xs text-codiq-text-muted">{t("price.profit")}</span>
        <strong className="text-lg text-codiq-text" data-testid="price-profit">
          {cost === null || now === null ? "—" : iqd(now - cost)}
        </strong>
      </div>
    </div>
  );
}

/** The price and the one after a discount, and what the shopper will read. */
export function PriceBoxes(props: {
  prices: Prices;
  label: string;
  set: (change: Partial<Prices>) => void;
}) {
  const { prices, set } = props;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          {...NUMBER}
          required
          label={props.label}
          value={prices.priceIqd}
          onChange={(event) => set({ priceIqd: event.target.value })}
        />
        <Input
          {...NUMBER}
          label={t("price.final")}
          value={prices.finalIqd}
          onChange={(event) => set({ finalIqd: event.target.value })}
        />
      </div>
      <Seen form={prices} />
    </>
  );
}

export function PriceCard({ form, set }: Props) {
  const maySeeCost = useMay()("catalog.products.update");
  return (
    <Card className="space-y-4">
      <h2 className="font-bold text-codiq-text">{t("price.title")}</h2>
      <PriceBoxes prices={form} set={set} label={t("productForm.price")} />
      {maySeeCost ? <CostBoxes form={form} set={set} /> : null}
    </Card>
  );
}
