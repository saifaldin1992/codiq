/**
 * codiq — merchant delivery-rate management (settings ← shipping).
 * The 18 governorate rows are seeded disabled at store creation; a store can
 * only receive checkout orders for governorates enabled here with a price.
 */
import { wholeNumber } from "@/lib/whole-number";
import { useCallback, useEffect, useState } from "react";
import { governorateLabel } from "@shared/geo/governorates";
import { CircleAlert, LoaderCircle, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardApiError as ApiError, dashboardApi } from "@/lib/dashboard-api";
import { numberFormat } from "@/lib/locale";
import { t } from "@/i18n";
import { arDeliveryDays as days } from "@/i18n/ar-delivery-days";
import { DaysField } from "@/components/delivery-rates/days-field";

type Rate = {
  governorate: string;
  amountIqd: number;
  isEnabled: boolean;
  minDays: number | null; // ج-7
  maxDays: number | null;
  updatedAt: string;
};
type RateChange = {
  amountIqd?: number;
  isEnabled?: boolean;
  days?: { min: number; max: number } | null;
};

const BAD_AMOUNT = "سعر التوصيل يجب أن يكون رقمًا صحيحًا غير سالب بالدينار العراقي.";
const UNEXPECTED = "خطأ غير متوقع.";
const api = <T,>(url: string, init?: RequestInit) =>
  dashboardApi<T>(url, init, "تعذر تنفيذ الطلب.");

export function DeliveryRatesManager({ storeSlug }: { storeSlug?: string }) {
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyGovernorate, setBusyGovernorate] = useState<string | null>(null);
  const [allDraft, setAllDraft] = useState("");
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/delivery-rates`
    : null;

  const load = useCallback(async () => {
    if (!base) return;
    try {
      const result = await api<{ rates: Rate[] }>(base);
      setRates(result.rates);
      setDrafts(
        Object.fromEntries(result.rates.map((rate) => [rate.governorate, String(rate.amountIqd)]))
      );
      setFailure(null);
    } catch (error) {
      setFailure(
        error instanceof ApiError && error.code === "STAFF_PERMISSION_DENIED"
          ? "هذه الجلسة لا تملك صلاحية إدارة الإعدادات (403)."
          : error instanceof Error
            ? error.message
            : UNEXPECTED
      );
      setRates(null);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(governorate: string, body: RateChange) {
    if (!base) return;
    setBusyGovernorate(governorate);
    setNotice(null);
    try {
      const result = await api<{ rate: Rate }>(`${base}/${encodeURIComponent(governorate)}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });
      setRates(
        (current) =>
          current?.map((rate) => (rate.governorate === governorate ? result.rate : rate)) ?? null
      );
      setDrafts((current) => ({ ...current, [governorate]: String(result.rate.amountIqd) }));
      const label = governorateLabel(governorate);
      setNotice(
        body.days !== undefined
          ? days.saved.replace("{governorate}", label)
          : `حُفظ سعر التوصيل لمحافظة ${label}.`
      );
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : UNEXPECTED);
    } finally {
      setBusyGovernorate(null);
    }
  }

  /** ع-5: one price on every row in one request; which rows are on does not change. */
  async function applyToAll() {
    const amount = wholeNumber(allDraft.trim());
    if (!base || amount === null) {
      setFailure(BAD_AMOUNT);
      return;
    }
    setBusyGovernorate("*");
    setNotice(null);
    try {
      const result = await api<{ rates: Rate[] }>(base, {
        method: "PUT",
        body: JSON.stringify({ amountIqd: amount }),
      });
      setRates(result.rates);
      setDrafts(Object.fromEntries(result.rates.map((r) => [r.governorate, String(r.amountIqd)])));
      setNotice(t("delivery.applyAll.done", { amount: numberFormat.format(amount) }));
      setFailure(null);
      setAllDraft("");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : UNEXPECTED);
    } finally {
      setBusyGovernorate(null);
    }
  }

  function submitAmount(rate: Rate) {
    const draft = (drafts[rate.governorate] ?? "").trim();
    // Emptied to type a new price, then left: that is no price, not free delivery.
    if (!draft)
      return setDrafts((current) => ({ ...current, [rate.governorate]: String(rate.amountIqd) }));
    const amount = wholeNumber(draft);
    if (amount === null) {
      setFailure(BAD_AMOUNT);
      return;
    }
    if (amount === rate.amountIqd) return;
    void save(rate.governorate, { amountIqd: amount });
  }

  if (!storeSlug) {
    return (
      <div className="max-w-[760px] rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 text-sm font-semibold text-codiq-danger shadow-[0_16px_44px_rgba(31,55,98,0.055)]">
        افتح اللوحة عبر مسار متجر محدد قبل إدارة التوصيل.
      </div>
    );
  }

  const enabledCount = rates?.filter((rate) => rate.isEnabled).length ?? 0;

  return (
    <div className="max-w-[1030px] space-y-5">
      <div className="rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-9">
        <p className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wide text-codiq-accent">
          <Truck className="h-4 w-4" /> أسعار التوصيل حسب المحافظة
        </p>
        <h2 className="mb-1 text-xl font-bold text-codiq-text">أين يوصّل متجرك وبكم؟</h2>
        <p className="mb-5 text-sm leading-6 text-codiq-text-muted">
          لا يقبل المتجر أي طلب شراء لمحافظة غير مفعّلة هنا. فعّل المحافظات التي تغطيها وحدّد سعر
          التوصيل بالدينار العراقي.
        </p>
        {failure ? (
          <p
            data-testid="delivery-error"
            className="mb-4 flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-4 py-3 text-sm font-semibold text-codiq-danger"
          >
            <CircleAlert className="h-4 w-4" /> {failure}
          </p>
        ) : null}
        {notice ? (
          <p
            data-testid="delivery-notice"
            className="mb-4 rounded-2xl bg-codiq-success-soft px-4 py-3 text-sm font-semibold text-codiq-success"
          >
            {notice}
          </p>
        ) : null}
        {rates === null && !failure ? (
          <p className="text-sm text-codiq-text-muted">
            <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> جارٍ التحميل…
          </p>
        ) : null}
        {rates ? (
          <div className="space-y-4">
            <p
              data-testid="delivery-enabled-count"
              className="inline-flex items-center gap-2 rounded-full bg-codiq-neutral-soft px-3 py-1.5 text-xs font-semibold text-codiq-text-muted"
            >
              المحافظات المفعّلة: {numberFormat.format(enabledCount)} من{" "}
              {numberFormat.format(rates.length)}
            </p>
            <form
              data-testid="delivery-apply-all"
              className="flex flex-wrap items-center gap-2 rounded-2xl bg-codiq-surface-sunken px-4 py-3"
              onSubmit={(event) => {
                event.preventDefault();
                void applyToAll();
              }}
            >
              <label htmlFor="delivery-all-amount" className="text-sm font-bold text-codiq-text">
                {t("delivery.applyAll.label")}
              </label>
              <input
                id="delivery-all-amount"
                data-testid="delivery-all-amount"
                type="number"
                min={0}
                step={250}
                inputMode="numeric"
                className="w-28 rounded-xl border border-codiq-border-strong bg-codiq-surface px-2.5 py-1.5 text-left text-sm font-semibold text-codiq-text outline-none focus:border-codiq-accent"
                value={allDraft}
                onChange={(event) => setAllDraft(event.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                disabled={!allDraft.trim() || busyGovernorate !== null}
              >
                {t("delivery.applyAll.button")}
              </Button>
              <p className="basis-full text-xs text-codiq-text-muted">
                {t("delivery.applyAll.hint")}
              </p>
              <p className="basis-full text-xs text-codiq-text-muted">{days.hint}</p>
            </form>
            <div className="grid gap-2 lg:grid-cols-2">
              {rates.map((rate) => (
                <div
                  key={rate.governorate}
                  data-testid={`delivery-rate-${rate.governorate}`}
                  className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl px-4 py-3 ${rate.isEnabled ? "bg-codiq-surface-sunken" : "bg-codiq-surface-sunken opacity-80"}`}
                >
                  <label className="flex min-w-0 items-center gap-3">
                    <input
                      data-testid={`delivery-toggle-${rate.governorate}`}
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-codiq-accent"
                      checked={rate.isEnabled}
                      disabled={busyGovernorate === rate.governorate}
                      onChange={(event) =>
                        void save(rate.governorate, { isEnabled: event.target.checked })
                      }
                    />
                    <span className="truncate text-sm font-bold text-codiq-text">
                      {governorateLabel(rate.governorate)}
                    </span>
                  </label>
                  <div className="flex shrink-0 items-center gap-2">
                    <input
                      aria-label={t("fieldName.deliveryFee", {
                        governorate: governorateLabel(rate.governorate),
                      })}
                      data-testid={`delivery-amount-${rate.governorate}`}
                      type="number"
                      min={0}
                      step={250}
                      inputMode="numeric"
                      className="w-24 rounded-xl border border-codiq-border-strong bg-codiq-surface px-2.5 py-1.5 text-left text-sm font-semibold text-codiq-text outline-none focus:border-codiq-accent"
                      value={drafts[rate.governorate] ?? String(rate.amountIqd)}
                      disabled={busyGovernorate === rate.governorate}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [rate.governorate]: event.target.value,
                        }))
                      }
                      onBlur={() => submitAmount(rate)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") submitAmount(rate);
                      }}
                    />
                    <span className="text-xs font-semibold text-codiq-text-muted">د.ع</span>
                  </div>
                  <DaysField
                    governorate={rate.governorate}
                    minDays={rate.minDays}
                    maxDays={rate.maxDays}
                    disabled={busyGovernorate === rate.governorate}
                    onSave={(next) => void save(rate.governorate, { days: next })}
                    onInvalid={setFailure}
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-codiq-neutral-soft px-4 py-3 text-xs font-semibold text-codiq-text-muted">
              <span>يُحفظ السعر عند مغادرة الحقل أو بضغط Enter، ويُحفظ التفعيل فور تبديله.</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-codiq-accent"
                onClick={() => void load()}
              >
                تحديث
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
