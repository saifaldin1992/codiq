/**
 * «عجلة الجوائز» — the owner's wheel: settings, prizes with weights and stock
 * (shown only here), prizes to send, and a shopper's log for support.
 */
import "@/i18n/for-platform-rewards"; // first: its words
import { t } from "@/i18n";
import { useEffect, useRef, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { NotRead, PanelNotRead } from "@/components/ui/not-read";
import { PrizeQueue } from "@/components/market-wheel/prize-queue";
import { useAct } from "@/hooks/useAct";
import { usePanelRead } from "@/hooks/usePanelRead";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { Notice } from "@/components/ui/notice";
import { SelectField, TextField } from "@/components/ui/field";
import { PrizeWeightField } from "@/components/prize-weight-field";
import { Card } from "@/components/ui/card";
import { dayTime, iqd, num } from "@/lib/locale";
import { requireWhole } from "@/lib/whole-number";

type Prize = {
  id: string;
  label: string;
  kind: string;
  weight: number;
  stock: number | null;
  wonCount: number;
  points: number | null;
  couponId: string | null;
  position: number;
  isActive: boolean;
};
type Wheel = {
  id: string;
  slug: string;
  title: string;
  howToPlay: string | null;
  isOpen: boolean;
  startsAt: string;
  endsAt: string;
  dailyFreeSpins: number;
  iqdPerExtraSpin: number;
  maxExtraSpinsPerOrder: number;
  maxWinsPerShopper: number;
  claimDays: number;
  prizes: Prize[];
};
type Coupon = { id: string; code: string; title: string };
const NEW_PRIZE = {
  label: "",
  kind: "points",
  weight: "10",
  stock: "",
  points: "",
  couponId: "",
};
const KIND: Record<string, string> = {
  nothing: "حظّ أوفر",
  points: "نقاط",
  coupon: "كوبون",
  physical: "جائزة عينيّة",
};

type Spun = { spins: number; wins: Record<string, number> };

/** How it goes, counted again after every act on the wheel. */
function WheelReport({ wheel }: { wheel: Wheel }) {
  const read = usePanelRead<Spun>(`/api/platform/market/wheels/${wheel.id}/report`);
  const { view: report, reload } = read;
  const counted = useRef(wheel);
  useEffect(() => {
    if (counted.current === wheel) return;
    counted.current = wheel;
    void reload();
  }, [wheel, reload]);
  if (!report) return <PanelNotRead of={wheel.title} why={read.unread} onRetry={read.reload} />;
  return (
      <p
        className="text-sm font-semibold text-codiq-text"
        data-testid="wheel-report"
      >
        {num(report.spins)} لفّة ·{" "}
        {num(Object.values(report.wins).reduce((sum, count) => sum + count, 0))}{" "}
        فوز ({num(report.wins.pending ?? 0)} بانتظار الاستلام،{" "}
        {num(report.wins.shipping ?? 0)} بالطريق)
      </p>
  );
}

export function PlatformMarketWheelPanel() {
  const read = usePanelRead<Wheel[]>("/api/platform/market/wheels", "wheels");
  const offered = usePanelRead<Coupon[]>("/api/platform/market/coupons", "coupons");
  const wheels = read.view;
  const coupons = offered.view ?? [];
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [prize, setPrize] = useState(NEW_PRIZE);
  const [phone, setPhone] = useState("");
  const [support, setSupport] = useState<{
    shopper: { fullName: string | null };
    spins: { id: string; prizeLabel: string; at: string }[];
  } | null>(null);
  const wheel = wheels?.[0] ?? null;
  const { busy, act } = useAct((why) => {
    setFailure(why);
    setNotice(null);
  });
  const run = (action: () => Promise<unknown>, text: string) =>
    act(async () => {
      await action();
      setNotice(text);
      setFailure(null);
      await read.reload();
    });
  const settings = (patch: Partial<Wheel>, fresh = false) => {
    const base = (fresh ? null : wheel) ?? {
      slug: "wheel",
      title: "عجلة الجوائز",
      howToPlay: null,
      isOpen: false,
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      dailyFreeSpins: 1,
      iqdPerExtraSpin: 25000,
      maxExtraSpinsPerOrder: 3,
      maxWinsPerShopper: 3,
      claimDays: 7,
    };
    const full = { id: "", prizes: [], ...base, ...patch } as Wheel;
    const { id: _id, prizes: _prizes, ...rest } = full;
    return JSON.stringify(rest);
  };
  if (read.unread) return <NotRead why={read.unread} onRetry={() => void read.reload()} />;
  if (!wheels) return <LoadingSkeleton />;
  return (
    <div className="max-w-[1030px] space-y-4" data-testid="platform-market-wheel">
      <Notice tone="danger" testId="market-wheel-admin-error">{failure}</Notice>
      <Notice tone="success" testId="market-wheel-admin-notice">{notice}</Notice>
      <Card as="section" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-codiq-text-secondary">
            {wheel ? "تُدار هنا أحدث عجلة. عجلة جديدة تبدأ موسماً جديداً بجوائزه." : "لا عجلة بعد."}
          </p>
          <Button
            variant={wheel ? "outline" : "default"}
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  call("/api/platform/market/wheels", {
                    method: "POST",
                    body: settings({ slug: `wheel-${Date.now().toString(36)}` }, true),
                  }),
                "أُنشئت العجلة (مسكّرة)."
              )
            }
            data-testid="wheel-create"
          >
            <Plus className="h-4 w-4" /> عجلة جديدة
          </Button>
        </div>
      </Card>
      <PrizeQueue busy={busy} run={run} />
      {!wheel ? null : (
        <>
          <Card as="section" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-codiq-text">{wheel.title}</h3>
              <Button
                variant={wheel.isOpen ? "outline" : "default"}
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      call(`/api/platform/market/wheels/${wheel.id}`, {
                        method: "PUT",
                        body: settings({ isOpen: !wheel.isOpen }),
                      }),
                    wheel.isOpen ? "سُكّرت العجلة." : "فُتحت العجلة."
                  )
                }
                data-testid="wheel-toggle"
              >
                {wheel.isOpen ? "تسكير العجلة" : "فتح العجلة"}
              </Button>
            </div>
            <WheelReport wheel={wheel} />
            <p className="text-xs text-codiq-text-muted">
              لفّات يوميّة {num(wheel.dailyFreeSpins)} · لفّة إضافيّة لكلّ{" "}
              {iqd(wheel.iqdPerExtraSpin)} (حتّى{" "}
              {num(wheel.maxExtraSpinsPerOrder)} للطلب) · أقصى فوز{" "}
              {num(wheel.maxWinsPerShopper)} · مهلة الاستلام {num(wheel.claimDays)} يوم
            </p>
          </Card>
          <Card as="section" className="space-y-3" data-testid="wheel-prizes">
            <h3 className="font-bold text-codiq-text">
              الجوائز (الأوزان والمخزون لا تصل المتسوّق)
            </h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-right text-xs text-codiq-text-muted">
                  <th>الجائزة</th>
                  <th>النوع</th>
                  <th>الوزن</th>
                  <th>الاحتمال</th>
                  <th>رُبح / المخزون</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {wheel.prizes.map((row) => {
                  const total =
                    wheel.prizes
                      .filter((entry) => entry.isActive)
                      .reduce((sum, entry) => sum + entry.weight, 0) || 1;
                  return (
                    <tr key={row.id} className="border-t border-codiq-border">
                      <td className="py-2">{row.label}</td>
                      <td>{KIND[row.kind]}</td>
                      <td>
                        <PrizeWeightField
                          prize={row}
                          onSave={(weight) =>
                            void run(
                              () =>
                                call(`/api/platform/market/wheel-prizes/${row.id}`, {
                                  method: "PUT",
                                  body: JSON.stringify({ ...row, weight }),
                                }),
                              "حُفظ الوزن."
                            )
                          }
                        />
                      </td>
                      <td>
                        {row.isActive
                          ? t("count.percent", { n: Math.round((row.weight / total) * 1000) / 10 })
                          : "—"}
                      </td>
                      <td>
                        {num(row.wonCount)}
                        {row.stock !== null ? ` / ${num(row.stock)}` : ""}
                      </td>
                      <td>
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () =>
                                call(`/api/platform/market/wheel-prizes/${row.id}`, {
                                  method: "PUT",
                                  body: JSON.stringify({ ...row, isActive: !row.isActive }),
                                }),
                              "حُفظت الجائزة."
                            )
                          }
                        >
                          {row.isActive ? "إيقاف" : "تفعيل"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="grid gap-2 sm:grid-cols-6">
              <TextField
                value={prize.label}
                onChange={(event) => setPrize({ ...prize, label: event.target.value })}
                placeholder="الاسم على العجلة"
                data-testid="prize-label"
              />
              <SelectField
                aria-label={t("fieldName.prizeKind")}
                value={prize.kind}
                onChange={(event) => setPrize({ ...prize, kind: event.target.value })}
                data-testid="prize-kind"
              >
                {Object.entries(KIND).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </SelectField>
              <TextField
                type="number"
                min={0}
                value={prize.weight}
                onChange={(event) => setPrize({ ...prize, weight: event.target.value })}
                placeholder="الوزن"
                data-testid="prize-weight"
              />
              {prize.kind === "nothing" ? (
                <span />
              ) : (
                <TextField
                  type="number"
                  min={0}
                  value={prize.stock}
                  onChange={(event) => setPrize({ ...prize, stock: event.target.value })}
                  placeholder="المخزون"
                  data-testid="prize-stock"
                />
              )}
              {prize.kind === "points" ? (
                <TextField
                  type="number"
                  min={1}
                  value={prize.points}
                  onChange={(event) => setPrize({ ...prize, points: event.target.value })}
                  placeholder="النقاط"
                  data-testid="prize-points"
                />
              ) : prize.kind === "coupon" ? (
                <SelectField
                  aria-label={t("fieldName.prizeCoupon")}
                  value={prize.couponId}
                  onChange={(event) => setPrize({ ...prize, couponId: event.target.value })}
                >
                  <option value="">اختر كوبوناً</option>
                  {coupons.map((coupon) => (
                    <option key={coupon.id} value={coupon.id}>
                      {coupon.code} — {coupon.title}
                    </option>
                  ))}
                </SelectField>
              ) : (
                <span />
              )}
              <Button
                disabled={busy || !prize.label}
                onClick={() =>
                  void run(
                    () =>
                      call(`/api/platform/market/wheels/${wheel.id}/prizes`, {
                        method: "POST",
                        body: JSON.stringify({
                          label: prize.label,
                          kind: prize.kind,
                          weight: requireWhole(prize.weight, t("wheel.newWeight")),
                          stock: prize.stock === "" ? null : Number(prize.stock),
                          points: prize.points ? Number(prize.points) : null,
                          couponId: prize.couponId || null,
                          position: wheel.prizes.length,
                        }),
                      }).then(() => setPrize(NEW_PRIZE)),
                    "أُضيفت الجائزة."
                  )
                }
                data-testid="prize-add"
              >
                <Plus className="h-4 w-4" /> إضافة
              </Button>
            </div>
          </Card>
          <Card as="section" className="space-y-3">
            <h3 className="font-bold text-codiq-text">سجلّ متسوّق (للدعم) — آخر 50 لفّة</h3>
            <div className="flex gap-2">
              <TextField
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="07XXXXXXXXX"
                dir="ltr"
              />
              <Button aria-label={t("fieldName.search")}
                variant="outline"
                onClick={() =>
                  void call<NonNullable<typeof support>>(
                    `/api/platform/market/wheel/support?phone=${encodeURIComponent(phone)}`
                  )
                    .then(setSupport)
                    .catch((error: Error) => setFailure(error.message))
                }
              >
                <Search className="h-4 w-4" />
              </Button>
            </div>
            {support ? (
              <ul className="text-xs text-codiq-text-secondary">
                {support.spins.map((row) => (
                  <li key={row.id}>
                    {dayTime(row.at)} — {row.prizeLabel}
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        </>
      )}
    </div>
  );
}
