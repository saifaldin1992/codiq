/** ق-532 — one change over the picked products; the old and the new price are seen first. */
import { useState } from "react";
import { type PriceAction, usableValue } from "@shared/merchant/price-change";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipTabs } from "@/components/ui/chip";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { wholeNumber } from "@/lib/whole-number";
import { Input } from "@/components/catalog/shared";
import { countedProducts, planChange, type PriceRow, type ProductStep } from "./plan";
import { span } from "./rows";

const SHOWN = 3;
const MOST = 200;
const ACTIONS: PriceAction[] = ["set", "up", "down"];

function Preview({ rows, steps }: { rows: PriceRow[]; steps: ProductStep[] }) {
  return (
    <ul className="divide-y divide-codiq-border" data-testid="price-preview">
      {rows.slice(0, SHOWN).map((row, at) => {
        const after = steps[at].variants.map((variant) => variant.toIqd);
        return (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
          >
            <span className="text-codiq-text">{row.name}</span>
            <span>
              <s className="text-codiq-text-muted">
                {span(row.variants.map((variant) => variant.priceIqd))}
              </s>{" "}
              <strong className="text-codiq-text">
                {new Set(after).size === 1 ? iqd(after[0]) : span(after)}
              </strong>
            </span>
          </li>
        );
      })}
      {rows.length > SHOWN ? (
        <li className="py-2 text-xs text-codiq-text-muted">
          {t("prices.others", { products: countedProducts(rows.length - SHOWN) })}
        </li>
      ) : null}
    </ul>
  );
}

type Props = { rows: PriceRow[]; busy: boolean; onApply: (steps: ProductStep[]) => void };

export function PriceChange({ rows, busy, onApply }: Props) {
  const [action, setAction] = useState<PriceAction>("set");
  const [typed, setTyped] = useState("");
  const value = wholeNumber(typed);
  const plan = usableValue(action, value) ? planChange(rows, action, value) : null;
  const products = countedProducts(rows.length);
  const choose = (next: PriceAction) => {
    setAction(next);
    setTyped("");
  };
  return (
    <Card as="section" className="space-y-4" data-testid="price-change">
      <h2 className="font-bold text-codiq-text">{t("prices.title", { products })}</h2>
      <div role="group" aria-label={t("prices.kind")}>
        <ChipTabs
          entries={ACTIONS.map((id) => ({ id, label: t(`prices.${id}`) }))}
          chosen={action}
          onChoose={choose}
          testId="price-action"
        />
      </div>
      <Input
        label={t(action === "set" ? "prices.newPrice" : "prices.share")}
        inputMode="numeric"
        autoComplete="off"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
      />
      <p className="text-xs leading-6 text-codiq-text-muted">
        {t(action === "set" ? "prices.setAll" : "prices.rounded")}
      </p>
      {plan ? <Preview rows={rows} steps={plan.steps} /> : null}
      {plan?.belowCost ? (
        <Notice tone="warning" testId="price-below-cost">
          {t("prices.belowCost", { products: countedProducts(plan.belowCost) })}
        </Notice>
      ) : null}
      {plan?.crossedGone ? (
        <Notice tone="warning">
          {t("prices.crossedGone", { products: countedProducts(plan.crossedGone) })}
        </Notice>
      ) : null}
      {rows.length > MOST ? <Notice tone="danger">{t("prices.tooMany")}</Notice> : null}
      <Button
        type="button"
        disabled={!plan || busy || rows.length > MOST}
        onClick={() => plan && onApply(plan.steps)}
        data-testid="price-apply"
      >
        {t("prices.apply", { products })}
      </Button>
    </Card>
  );
}
