/** The market's own coupons he may use on this order, one at a time; none, and nothing is drawn. */
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

type Offer = {
  walletId: string;
  code: string;
  title: string;
  usable: boolean;
  reason?: string | null;
  discountIqd: number;
};
type Props = { offered: Offer[]; chosen: string; choose: (walletId: string) => void };

export function PlatformCoupons({ offered, chosen, choose }: Props) {
  if (!offered.length) return null;
  return (
    <Card
      as="section"
      look="md"
      className="space-y-2"
      data-testid="market-checkout-platform-coupons"
    >
      <p className="text-sm font-black text-codiq-text">{t("market.coupons")}</p>
      {offered.map((entry) => (
        <label
          key={entry.walletId}
          className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-xs ${chosen === entry.walletId ? "border-codiq-accent bg-codiq-accent-soft" : "border-codiq-border"} ${entry.usable ? "" : "opacity-60"}`}
        >
          <span className="flex items-center gap-2">
            <input
              type="radio"
              name="platform-coupon"
              disabled={!entry.usable}
              checked={chosen === entry.walletId}
              onChange={() => choose(entry.walletId)}
              data-testid={`market-checkout-platform-${entry.code}`}
            />
            <span>
              <span className="block font-bold text-codiq-text">{entry.title}</span>
              {entry.reason ? (
                <span className="text-[11px] text-codiq-text-muted">{entry.reason}</span>
              ) : null}
            </span>
          </span>
          {entry.usable ? (
            <span className="font-black text-codiq-success">− {iqd(entry.discountIqd)}</span>
          ) : null}
        </label>
      ))}
      {chosen ? (
        <Button
          variant="text"
          type="button"
          onClick={() => choose("")}
          className="text-codiq-danger"
        >
          {t("market.coupons.none")}
        </Button>
      ) : null}
    </Card>
  );
}
