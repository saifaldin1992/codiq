/**
 * «عروض الساعة» — the store puts its products forward for an hour of a market
 * campaign at a percentage off. The store funds it: for that hour the product
 * simply sells lower. Live once the market approves; fixed once the hour starts.
 */
import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { askFirst } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { fetchAllPages } from "@/lib/paged-list";
import { dashboardApi as call, failureText } from "@/lib/dashboard-api";
import { iqd, LOCALE, num } from "@/lib/locale";
import { LoadingLine } from "@/components/ui/loading-line";
import { PanelNotRead } from "@/components/ui/not-read";
import { SelectField, } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";
import { Card } from "@/components/ui/card";

type Deal = {
  id: string;
  percentOff: number;
  status: string;
  decisionNote: string | null;
  product: { id: string; name: string; priceIqd: number };
};
type Slot = {
  id: string;
  title: string | null;
  startsAt: string;
  endsAt: string;
  open: boolean;
  deals: Deal[];
};
type Campaign = {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  startsAt: string;
  endsAt: string;
  minPercent: number;
  slots: Slot[];
};
type Product = { id: string; name: string; priceIqd: number };

const STATUS: Record<string, string> = {
  pending: "بانتظار موافقة السوق",
  approved: "معتمد",
  rejected: "مرفوض",
  withdrawn: "مسحوب",
};
const when = (iso: string) =>
  new Date(iso).toLocaleString(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Baghdad",
  });

export function MarketDealsPanel({ storeSlug }: { storeSlug?: string }) {
  const slug = encodeURIComponent(storeSlug ?? "");
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<Record<string, { productId: string; percentOff: number }>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const load = useCallback(async () => {
    try {
      setCampaigns(
        (await call<{ campaigns: Campaign[] }>(`/api/merchant/stores/${slug}/market-campaigns`))
          .campaigns
      );
      setUnread(null);
    } catch (error) {
      setUnread(failureText(error));
    }
  }, [slug]);
  const open = useCallback(() => {
    setFailure(null);
    void load();
    // Review batch 7, ت-٤: every page — a picker cannot «load more», and the first hundred
    // left a bigger store unable to choose its product 101.
    void fetchAllPages<Product>(
      `/api/merchant/stores/${slug}/market-catalog/products?limit=100`,
      "products"
    )
      .then(setProducts)
      .catch((error: Error) => setFailure(error.message));
  }, [load, slug]);
  useEffect(open, [open]);
  async function propose(slot: Slot, campaign: Campaign) {
    const entry = draft[slot.id];
    if (!entry?.productId) return;
    setNotice(null);
    await act(async () => {
      await call(`/api/merchant/stores/${slug}/market-deals`, {
        method: "POST",
        body: JSON.stringify({
          slotId: slot.id,
          productId: entry.productId,
          percentOff: Math.max(entry.percentOff || campaign.minPercent, 1),
        }),
      });
      setNotice("أُرسل العرض لموافقة السوق.");
      setFailure(null);
      await load();
    });
  }
  async function withdraw(deal: Deal) {
    if (!(await askFirst("deal", deal.product.name))) return;
    setNotice(null);
    await act(async () => {
      await call(`/api/merchant/stores/${slug}/market-deals/${deal.id}`, { method: "DELETE" });
      setNotice("سُحب العرض.");
      setFailure(null);
      await load();
    });
  }
  if (!campaigns)
    return unread ? (
      <PanelNotRead of={t("menu.marketDeals")} why={unread} onRetry={open} />
    ) : (
      <LoadingLine />
    );
  return (
    <div className="max-w-[960px] space-y-4" data-testid="market-deals-panel">
      <p className="rounded-2xl bg-codiq-accent-soft px-4 py-3 text-sm text-codiq-accent-on-soft">
        خلال ساعة العرض يُباع المنتج بسعره بعد الخصم في السوق وفي متجرك. الخصم على حساب متجرك، ولا
        يتغيّر شيء بعد بدء الساعة.
      </p>
      <Notice tone="danger" testId="market-deals-error">
        {failure ?? unread}
      </Notice>
      <Notice tone="success" testId="market-deals-notice">
        {notice}
      </Notice>
      {campaigns.length === 0 ? (
        <p className="rounded-[24px] bg-codiq-surface p-6 text-sm text-codiq-text-muted">
          لا حملات مفتوحة الآن.
        </p>
      ) : null}
      {campaigns.map((campaign) => (
        <Card
          as="section"
          key={campaign.id}
          className="space-y-3"
          data-testid={`market-deals-campaign-${campaign.slug}`}
        >
          <div>
            <h3 className="font-bold text-codiq-text">{campaign.title}</h3>
            <p className="text-xs text-codiq-text-muted">
              {when(campaign.startsAt)} — {when(campaign.endsAt)} · أقلّ خصم{" "}
              {t("count.percent", { n: campaign.minPercent })}
            </p>
          </div>
          {campaign.slots.length === 0 ? (
            <p className="text-sm text-codiq-text-muted">لا ساعات عروض بعد.</p>
          ) : null}
          <ul className="divide-y divide-codiq-border">
            {campaign.slots.map((slot) => (
              <li key={slot.id} className="space-y-2 py-3">
                <p className="inline-flex items-center gap-1 text-sm font-semibold text-codiq-text">
                  <Zap className="h-4 w-4 text-codiq-danger" />{" "}
                  {slot.title ?? "عرض الساعة"} — {when(slot.startsAt)}
                  {slot.open ? "" : " (بدأت)"}
                </p>
                {slot.deals.map((deal) => (
                  <div
                    key={deal.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-codiq-surface-sunken px-3 py-2 text-sm"
                    data-testid={`market-deal-${deal.id}`}
                  >
                    <span>
                      {deal.product.name} — خصم {num(deal.percentOff)}٪ ({iqd(deal.product.priceIqd)} ←{" "}
                      {iqd(
                        deal.product.priceIqd -
                          Math.ceil((deal.product.priceIqd * deal.percentOff) / 100)
                      )}
                      )
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-xs font-bold text-codiq-accent">
                        {STATUS[deal.status] ?? deal.status}
                        {deal.decisionNote ? ` — ${deal.decisionNote}` : ""}
                      </span>
                      {slot.open && (deal.status === "pending" || deal.status === "approved") ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void withdraw(deal)}
                        >
                          سحب
                        </Button>
                      ) : null}
                    </span>
                  </div>
                ))}
                {slot.open ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <SelectField
                      aria-label={t("fieldName.dealProduct")}
                      value={draft[slot.id]?.productId ?? ""}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          [slot.id]: {
                            percentOff: draft[slot.id]?.percentOff ?? campaign.minPercent,
                            productId: event.target.value,
                          },
                        })
                      }
                      className="w-auto min-w-[220px]"
                      data-testid={`market-deal-product-${slot.id}`}
                    >
                      <option value="">اختر منتجاً</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} — {iqd(product.priceIqd)}
                        </option>
                      ))}
                    </SelectField>
                    <label className="flex items-center gap-1 text-sm">
                      خصم{" "}
                      <NumberField
                        min={campaign.minPercent}
                        max={90}
                        value={draft[slot.id]?.percentOff ?? campaign.minPercent}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            [slot.id]: {
                              productId: draft[slot.id]?.productId ?? "",
                              percentOff: Number(event.target.value),
                            },
                          })
                        }
                        className="w-20"
                        data-testid={`market-deal-percent-${slot.id}`}
                      />
                      %
                    </label>
                    <Button
                      disabled={busy || !draft[slot.id]?.productId}
                      onClick={() => void propose(slot, campaign)}
                      data-testid={`market-deal-propose-${slot.id}`}
                    >
                      اقترح
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
