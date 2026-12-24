/** ق-498 — one of the platform's market coupons: what it gives, its stores, and pausing it. */
import { useState } from "react";
import { StoresPicker } from "@/components/platform-target";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

export type PlatformCoupon = {
  id: string;
  code: string;
  title: string;
  kind: "percent" | "fixed";
  percentOff: number | null;
  amountOffIqd: number | null;
  maxDiscountIqd: number | null;
  minSubtotalIqd: number;
  startsAt: string;
  endsAt: string;
  totalLimit: number | null;
  issuedCount: number;
  pointsCost: number;
  allStores: boolean;
  isActive: boolean;
  stores: { slug: string; name: string }[];
  used: number;
  description: string | null;
};

const asPicked = (stores: PlatformCoupon["stores"]) =>
  stores.map(({ slug, name }) => ({ value: slug, name }));

function detail(coupon: PlatformCoupon) {
  return [
    coupon.kind === "percent"
      ? t("count.percent", { n: coupon.percentOff ?? 0 })
      : iqd(coupon.amountOffIqd ?? 0),
    coupon.pointsCost ? t("platformCoupon.points", { n: coupon.pointsCost }) : null,
    coupon.totalLimit
      ? t("platformCoupon.givenOf", { n: coupon.issuedCount, max: coupon.totalLimit })
      : t("platformCoupon.given", { n: coupon.issuedCount }),
    t("platformCoupon.used", { n: coupon.used }),
    coupon.allStores ? null : t("marketContent.stores", { n: coupon.stores.length }),
  ]
    .filter(Boolean)
    .join(" · ");
}

function StoresEditor(props: {
  coupon: PlatformCoupon;
  busy: boolean;
  onSave: (storeSlugs: string[]) => Promise<boolean>;
}) {
  const [stores, setStores] = useState(() => asPicked(props.coupon.stores));
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {t("platformCoupon.stores")}
      </Button>
    );
  return (
    <div className="w-full space-y-2" data-testid={`coupon-stores-${props.coupon.code}`}>
      <StoresPicker stores={stores} onChange={setStores} testId="coupon-store" />
      <Button
        size="sm"
        disabled={props.busy || stores.length === 0}
        onClick={() =>
          void props
            .onSave(stores.map((store) => store.value))
            .then((done) => done && setOpen(false))
        }
      >
        {t("platformCoupon.saveStores")}
      </Button>
    </div>
  );
}

export function CouponRow(props: {
  coupon: PlatformCoupon;
  busy: boolean;
  onToggle: () => void;
  onStores: (storeSlugs: string[]) => Promise<boolean>;
}) {
  const { coupon, busy } = props;
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
      data-testid={`coupon-admin-${coupon.code}`}
    >
      <span>
        <span className="font-mono font-bold" dir="ltr">
          {coupon.code}
        </span>{" "}
        — {coupon.title}
        <span className="block text-xs text-codiq-text-muted">{detail(coupon)}</span>
      </span>
      <span className="flex gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={props.onToggle}>
          {t(coupon.isActive ? "platformCoupon.pause" : "platformCoupon.resume")}
        </Button>
      </span>
      {coupon.allStores ? null : (
        <StoresEditor coupon={coupon} busy={busy} onSave={props.onStores} />
      )}
    </li>
  );
}
