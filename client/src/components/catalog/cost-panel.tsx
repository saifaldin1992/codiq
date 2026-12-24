/**
 * Ideas study ج-2 — each variant's cost, beside its price, with the margin it leaves. Shown under
 * the product editor; the server answers only to someone who may edit products, and a refusal
 * simply hides the panel.
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { PanelNotRead } from "@/components/ui/not-read";
import { usePanelRead } from "@/hooks/usePanelRead";
import { dashboardApi } from "@/lib/dashboard-api";
import { numberFormat as number } from "@/lib/locale";
import { Input } from "./shared";

type VariantCost = {
  variantId: string;
  name: string;
  isDefault: boolean;
  priceIqd: number;
  costIqd: number | null;
};

const asCost = (text: string): number | null | undefined => {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 ? value : undefined;
};

const draftsOf = (list: VariantCost[]) =>
  Object.fromEntries(list.map((variant) => [variant.variantId, variant.costIqd?.toString() ?? ""]));

function Margin({ priceIqd, costText }: { priceIqd: number; costText: string }) {
  const cost = asCost(costText);
  const price = t("cost.panel.price", { amount: number.format(priceIqd) });
  if (cost === null || cost === undefined)
    return (
      <p className="text-[11px] text-codiq-text-muted">
        {price} · {t("cost.panel.noCost")}
      </p>
    );
  const margin = priceIqd - cost;
  const percent = priceIqd > 0 ? Math.round((margin / priceIqd) * 100) : 0;
  const tone = margin < 0 ? "text-codiq-danger" : "text-codiq-success";
  return (
    <p className="text-[11px] text-codiq-text-muted">
      {price} ·{" "}
      <span className={`font-bold ${tone}`}>
        {t("cost.panel.margin", { amount: number.format(margin), percent })}
      </span>
    </p>
  );
}

function CostRows({
  variants,
  drafts,
  setDrafts,
}: {
  variants: VariantCost[];
  drafts: Record<string, string>;
  setDrafts: (drafts: Record<string, string>) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {variants.map((variant) => (
        <div key={variant.variantId} className="space-y-1">
          <Input
            label={
              variants.length > 1
                ? `${variant.name} — ${t("cost.panel.cost")}`
                : t("cost.panel.cost")
            }
            type="number"
            min="0"
            data-testid={`cost-input-${variant.variantId}`}
            value={drafts[variant.variantId] ?? ""}
            onChange={(event) =>
              setDrafts({ ...drafts, [variant.variantId]: event.target.value })
            }
          />
          <Margin priceIqd={variant.priceIqd} costText={drafts[variant.variantId] ?? ""} />
        </div>
      ))}
    </div>
  );
}

/** A product's variant costs, and saving the drafts; `variants` is null until they are read. */
function useVariantCosts(base: string, productId: string) {
  const url = `${base}/products/${productId}/costs`;
  const { view: variants, setView: setVariants, ...read } = usePanelRead<VariantCost[]>(
    url,
    "variants"
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (variants) setDrafts(draftsOf(variants));
  }, [variants]);
  async function save() {
    if (!variants) return;
    const costs = variants.map((variant) => ({
      variantId: variant.variantId,
      costIqd: asCost(drafts[variant.variantId]),
    }));
    if (costs.some((cost) => cost.costIqd === undefined)) return setMessage(t("cost.panel.bad"));
    setBusy(true);
    try {
      const data = await dashboardApi<{ variants: VariantCost[] }>(url, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ costs }),
      });
      setVariants(data.variants);
      setMessage(t("cost.panel.saved"));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t("cost.panel.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { variants, drafts, setDrafts, busy, message, save, ...read };
}

export function ProductCostPanel({ base, productId }: { base: string; productId: string }) {
  const costs = useVariantCosts(base, productId);
  const { variants, drafts, setDrafts, busy, message, save } = costs;
  if (!variants)
    return <PanelNotRead of={t("cost.panel.title")} why={costs.unread} onRetry={costs.reload} />;
  return (
    <Card
      as="section"
      look="sm line"
      data-testid={`cost-panel-${productId}`}
      className="mt-3 space-y-3"
    >
      <div>
        <h4 className="text-sm font-bold text-codiq-text">{t("cost.panel.title")}</h4>
        <p className="mt-1 text-[11px] text-codiq-text-muted">
          {t("cost.panel.private")} {t("cost.panel.snapshot")}
        </p>
      </div>
      <CostRows variants={variants} drafts={drafts} setDrafts={setDrafts} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
          {t("cost.panel.save")}
        </Button>
        {message ? <p className="text-xs text-codiq-text-secondary">{message}</p> : null}
      </div>
    </Card>
  );
}
