/**
 * «كوبونات المنصّة والنقاط» — the owner's market coupons (the platform pays
 * them: the store is still paid in full) and what the programme costs.
 */
import "@/i18n/for-platform-rewards"; // first: its words
import { t } from "@/i18n";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { Notice } from "@/components/ui/notice";
import { SelectField, TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { iqd, num } from "@/lib/locale";
import { CouponRow, type PlatformCoupon as Coupon } from "@/components/market-coupons/coupon-row";
import { StoresPicker } from "@/components/platform-target";
import { NotRead, PanelNotRead } from "@/components/ui/not-read";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";

type Report = {
  platformDiscountIqd: number;
  pointsOutstanding: number;
  couponsIssued: number;
  couponsUsed: number;
};
const EMPTY = {
  code: "",
  title: "",
  kind: "percent" as "percent" | "fixed",
  value: 10,
  maxDiscountIqd: "",
  minSubtotalIqd: "0",
  days: 30,
  totalLimit: "",
  pointsCost: "0",
  allStores: true,
  stores: [] as { value: string; name: string }[],
};

export function PlatformMarketCouponsPanel() {
  const list = usePanelRead<Coupon[]>("/api/platform/market/coupons", "coupons");
  const costs = usePanelRead<Report>("/api/platform/market/rewards/report");
  const { view: coupons } = list;
  const { view: report } = costs;
  const [draft, setDraft] = useState(EMPTY);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct((why) => {
    setFailure(why);
    setNotice(null);
  });
  const load = () => Promise.all([list.reload(), costs.reload()]);
  const said = (words: string) => {
    setNotice(words);
    setFailure(null);
  };
  const body = (coupon: Coupon, patch: Partial<Coupon>) => JSON.stringify({ ...coupon, ...patch });
  /** The coupon and the stores it works in are one act (ق-498). */
  const create = () =>
    act(async () => {
      const made = await call<{ coupon: Coupon }>("/api/platform/market/coupons", {
        method: "POST",
        body: JSON.stringify({
          code: draft.code,
          title: draft.title,
          kind: draft.kind,
          percentOff: draft.kind === "percent" ? draft.value : null,
          amountOffIqd: draft.kind === "fixed" ? draft.value : null,
          maxDiscountIqd: draft.maxDiscountIqd ? Number(draft.maxDiscountIqd) : null,
          minSubtotalIqd: Number(draft.minSubtotalIqd) || 0,
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + draft.days * 86_400_000).toISOString(),
          totalLimit: draft.totalLimit ? Number(draft.totalLimit) : null,
          pointsCost: Number(draft.pointsCost) || 0,
          allStores: draft.allStores,
          storeSlugs: draft.allStores ? [] : draft.stores.map((store) => store.value),
          isActive: true,
        }),
      });
      said(`أُنشئ الكوبون ${made.coupon.code}.`);
      setDraft(EMPTY);
      await load();
    });
  const saveStores = (coupon: Coupon, storeSlugs: string[]) =>
    act(async () => {
      await call(`/api/platform/market/coupons/${coupon.id}/stores`, {
        method: "PUT",
        body: JSON.stringify({ storeSlugs }),
      });
      said(t("platformCoupon.storesSaved", { code: coupon.code }));
      await load();
    });
  const toggle = (coupon: Coupon) =>
    act(async () => {
      await call(`/api/platform/market/coupons/${coupon.id}`, {
        method: "PUT",
        body: body(coupon, { isActive: !coupon.isActive }),
      });
      await load();
    });
  const placed = draft.allStores || draft.stores.length > 0;
  const ready = Boolean(draft.code && draft.title && draft.value) && placed;
  return (
    <div className="max-w-[1030px] space-y-4" data-testid="platform-market-coupons">
      {report ? (
        <section className="grid gap-3 sm:grid-cols-4" data-testid="market-rewards-report">
          {[
            ["ما تحمّلته المنصّة", iqd(report.platformDiscountIqd)],
            ["كوبونات وُزّعت", num(report.couponsIssued)],
            ["كوبونات استُخدمت", num(report.couponsUsed)],
            ["نقاط في أرصدة المتسوّقين", num(report.pointsOutstanding)],
          ].map(([label, value]) => (
            <Card look="md line" key={label}>
              <p className="text-xs text-codiq-text-muted">{label}</p>
              <p className="text-lg font-black text-codiq-text">{value}</p>
            </Card>
          ))}
        </section>
      ) : null}
      <PanelNotRead
        of="ما تحمّلته المنصّة"
        why={costs.unread}
        onRetry={costs.reload}
      />
      <Notice tone="danger" testId="market-coupons-admin-error">{failure}</Notice>
      <Notice tone="success" testId="market-coupons-admin-notice">{notice}</Notice>
      <Card as="section" className="space-y-3">
        <h3 className="font-bold text-codiq-text">كوبون جديد</h3>
        <p className="text-xs text-codiq-text-muted">
          كوبون السوق على حساب المنصّة: يدفع المتسوّق أقلّ، ويُدفع للمتجر كامل المبلغ.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <TextField
            value={draft.code}
            onChange={(event) => setDraft({ ...draft, code: event.target.value.toUpperCase() })}
            placeholder="الرمز، مثل: WELCOME10"
            dir="ltr"
            data-testid="coupon-new-code"
          />
          <TextField
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            placeholder="العنوان"
            data-testid="coupon-new-title"
          />
          <SelectField
            aria-label={t("fieldName.couponKind")}
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value as typeof draft.kind })}
          >
            <option value="percent">نسبة %</option>
            <option value="fixed">مبلغ ثابت</option>
          </SelectField>
          <label className="text-xs text-codiq-text-secondary">
            {draft.kind === "percent" ? "النسبة %" : "المبلغ (د.ع)"}
            <TextField
              type="number"
              min={1}
              value={draft.value}
              onChange={(event) => setDraft({ ...draft, value: Number(event.target.value) })}
              data-testid="coupon-new-value"
            />
          </label>
          <label className="text-xs text-codiq-text-secondary">
            أقصى خصم (اختياريّ)
            <TextField
              type="number"
              min={1}
              value={draft.maxDiscountIqd}
              onChange={(event) => setDraft({ ...draft, maxDiscountIqd: event.target.value })}
            />
          </label>
          <label className="text-xs text-codiq-text-secondary">
            أقلّ طلب
            <TextField
              type="number"
              min={0}
              value={draft.minSubtotalIqd}
              onChange={(event) => setDraft({ ...draft, minSubtotalIqd: event.target.value })}
            />
          </label>
          <label className="text-xs text-codiq-text-secondary">
            صالح لمدّة (يوم)
            <TextField
              type="number"
              min={1}
              max={365}
              value={draft.days}
              onChange={(event) => setDraft({ ...draft, days: Number(event.target.value) })}
            />
          </label>
          <label className="text-xs text-codiq-text-secondary">
            الكمّيّة (اختياريّ)
            <TextField
              type="number"
              min={1}
              value={draft.totalLimit}
              onChange={(event) => setDraft({ ...draft, totalLimit: event.target.value })}
            />
          </label>
          <label className="text-xs text-codiq-text-secondary">
            سعره بالنقاط (٠ = مجّانيّ)
            <TextField
              type="number"
              min={0}
              value={draft.pointsCost}
              onChange={(event) => setDraft({ ...draft, pointsCost: event.target.value })}
              data-testid="coupon-new-points"
            />
          </label>
        </div>
        <SelectField
          aria-label={t("platformCoupon.where")}
          value={draft.allStores ? "all" : "some"}
          onChange={(event) => setDraft({ ...draft, allStores: event.target.value === "all" })}
          data-testid="coupon-new-where"
        >
          <option value="all">{t("platformCoupon.everywhere")}</option>
          <option value="some">{t("platformCoupon.some")}</option>
        </SelectField>
        {draft.allStores ? null : (
          <StoresPicker
            stores={draft.stores}
            onChange={(stores) => setDraft({ ...draft, stores })}
            testId="coupon-new-store"
          />
        )}
        <Button
          disabled={busy || !ready}
          onClick={() => void create()}
          data-testid="coupon-new-create"
        >
          <Plus className="h-4 w-4" /> إنشاء
        </Button>
      </Card>
      <Card as="section" className="space-y-3">
        {list.unread ? <NotRead why={list.unread} onRetry={() => void list.reload()} /> : null}
        {!coupons ? list.unread ? null : <LoadingSkeleton /> : coupons.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">لا كوبونات بعد.</p>
        ) : (
          <ul className="divide-y divide-codiq-border">
            {coupons.map((coupon) => (
              <CouponRow
                key={coupon.id}
                coupon={coupon}
                busy={busy}
                onToggle={() => void toggle(coupon)}
                onStores={(storeSlugs) => saveStores(coupon, storeSlugs)}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
