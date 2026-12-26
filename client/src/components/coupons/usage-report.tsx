/**
 * «التسويق ← التقارير» — coupon usage, moved out of MerchantAnalytics.tsx. «الاستخدامات
 * المحتسبة» leave out cancelled and rejected orders (the coupon engine's own consuming
 * definition); «كل التسجيلات» is the full append-only ledger. Ideas study ع-6 adds the totals
 * per campaign tag the merchant put on his coupons (analytics.service.ts `couponsUsage`).
 */
import "@/i18n/for-coupons"; // first: its words
import { TicketPercent } from "lucide-react";
import { t } from "@/i18n";
import { numberFormat as number } from "@/lib/locale";
import { kindLabels } from "./shared";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type CouponUsage = {
  id: string;
  code: string;
  kind: string;
  isActive: boolean;
  maxUsesTotal: number | null;
  campaignTag?: string | null;
  consumingUses: number;
  redemptionsTotal: number;
  discountIqd: number;
  waivedDeliveryFeeIqd: number;
};
type CampaignUsage = {
  campaignTag: string;
  coupons: number;
  consumingUses: number;
  discountIqd: number;
  waivedDeliveryFeeIqd: number;
};
export type CouponUsageAnswer = { coupons: CouponUsage[]; campaigns?: CampaignUsage[] };

const iqd = (amount: number) => t("couponUsage.iqd", { amount: number.format(amount) });
const head = "pb-2 pl-3";
const cell = "py-2.5 pl-3";
/** On a phone the row keeps what answers «how much»; the rest is in the coupon's own card. */
const wide = "max-sm:hidden";

function CampaignTotals({ campaigns }: { campaigns: CampaignUsage[] }) {
  if (!campaigns.length) return null;
  return (
    <div data-testid="coupon-campaigns" className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {campaigns.map((campaign) => (
        <div
          key={campaign.campaignTag}
          data-testid={`coupon-campaign-${campaign.campaignTag}`}
          className="rounded-2xl bg-codiq-surface-sunken px-4 py-3"
        >
          <p className="text-sm font-black text-codiq-text">{campaign.campaignTag}</p>
          <p className="mt-1 text-xs text-codiq-text-secondary">
            {t("couponUsage.campaignLine", {
              coupons: number.format(campaign.coupons),
              uses: number.format(campaign.consumingUses),
              discount: iqd(campaign.discountIqd + campaign.waivedDeliveryFeeIqd),
            })}
          </p>
        </div>
      ))}
    </div>
  );
}

function UsageRow({ coupon }: { coupon: CouponUsage }) {
  const state = coupon.isActive
    ? "bg-codiq-success-soft text-codiq-success"
    : "bg-codiq-danger-soft text-codiq-danger-on-soft";
  return (
    <tr className="border-t border-codiq-neutral-soft" data-testid={`coupon-usage-${coupon.code}`}>
      <td className={cell}>
        <span className="font-black text-codiq-text" dir="ltr">
          {coupon.code}
        </span>
        <Badge size="sm" className={`mr-2 ${state}`}>
          {t(coupon.isActive ? "couponUsage.active" : "couponUsage.paused")}
        </Badge>
      </td>
      <td className={`${cell} ${wide} text-xs font-semibold text-codiq-text-secondary`}>
        {kindLabels[coupon.kind as keyof typeof kindLabels] ?? coupon.kind}
      </td>
      <td className={`${cell} ${wide} text-xs text-codiq-text-secondary`}>
        {coupon.campaignTag ?? "—"}
      </td>
      <td className={`${cell} font-bold text-codiq-text`}>
        {number.format(coupon.consumingUses)}
        {coupon.maxUsesTotal ? (
          <span className="text-xs font-semibold text-codiq-text-muted">
            {" "}
            {t("couponUsage.of", { max: coupon.maxUsesTotal })}
          </span>
        ) : null}
      </td>
      <td className={`${cell} ${wide} text-codiq-text-secondary`}>
        {number.format(coupon.redemptionsTotal)}
      </td>
      <td className={`${cell} font-bold text-codiq-text`}>{iqd(coupon.discountIqd)}</td>
      <td className="py-2.5 font-bold text-codiq-text">{iqd(coupon.waivedDeliveryFeeIqd)}</td>
    </tr>
  );
}

export function CouponUsageReport({ usage }: { usage: CouponUsageAnswer }) {
  const coupons = usage.coupons;
  return (
    <Card look="xl">
      <h2 className="mb-1 flex items-center gap-2 font-bold text-codiq-text">
        <TicketPercent className="h-4.5 w-4.5 text-codiq-accent" /> {t("couponUsage.title")}
      </h2>
      <p className="mb-4 text-xs text-codiq-text-muted">{t("couponUsage.hint")}</p>
      <CampaignTotals campaigns={usage.campaigns ?? []} />
      {coupons.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm">
            <thead>
              <tr className="text-[11px] font-bold text-codiq-text-muted">
                <th className={head}>{t("couponUsage.coupon")}</th>
                <th className={`${head} ${wide}`}>{t("couponUsage.kind")}</th>
                <th className={`${head} ${wide}`}>{t("couponUsage.campaign")}</th>
                <th className={head}>{t("couponUsage.consuming")}</th>
                <th className={`${head} ${wide}`}>{t("couponUsage.all")}</th>
                <th className={head}>{t("couponUsage.discount")}</th>
                <th className="pb-2">{t("couponUsage.waived")}</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => (
                <UsageRow key={coupon.id} coupon={coupon} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="rounded-2xl bg-codiq-surface-sunken px-4 py-6 text-center text-sm text-codiq-text-muted">
          {t("couponUsage.empty")}
        </p>
      )}
    </Card>
  );
}
