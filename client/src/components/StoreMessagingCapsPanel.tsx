/**
 * ق-180 — the owner's hand on one store's daily message ceilings.
 *
 * The three columns were built for exactly this («so the platform owner can
 * tighten a particular store without a deploy») and had no writer but a test.
 * Marketing is the store's own volume; the two operational ceilings are
 * anti-abuse walls from 19-د — set them low only for a store you distrust,
 * because a busy honest store's order confirmations sit behind them too.
 */
import { useCallback, useEffect, useState } from "react";
import { CircleAlert, Gauge, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardApiError as ApiError, dashboardApi } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import { usePlatformMay } from "@/lib/platform-may";
import { integerPart, wholeNumber } from "@/lib/whole-number";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

type Caps = {
  marketingDailyCap: number;
  operationalDailyCap: number;
  operationalRecipientDailyCap: number;
};

const api = <T,>(url: string, init?: RequestInit) =>
  dashboardApi<T>(url, init, "تعذر تنفيذ الطلب.");

const FIELDS: { key: keyof Caps; label: string; hint: string; min: number; max: number }[] = [
  {
    key: "marketingDailyCap",
    label: "رسائل تسويقية في اليوم",
    hint: "صفر يوقف التسويق لهذا المتجر. فوق السقف تُؤجَّل الرسائل إلى الغد ولا تُحذف.",
    min: 0,
    max: 10000,
  },
  {
    key: "operationalDailyCap",
    label: "رسائل تشغيلية في اليوم",
    hint: "قاطع دائرة لمتجرٍ واحد — تأكيدات الطلبات وحالاتها. ضعه بعيداً عن حجم متجرٍ نشط.",
    min: 1,
    max: 100000,
  },
  {
    key: "operationalRecipientDailyCap",
    label: "رسائل تشغيلية للمستلم الواحد في اليوم",
    hint: "الضابط الدقيق: لا زبون صادق يتلقّى عشرين رسالة تشغيلية من متجرٍ واحد في يوم.",
    min: 1,
    max: 1000,
  },
];

export function StoreMessagingCapsPanel({ storeSlug }: { storeSlug: string }) {
  const [caps, setCaps] = useState<Caps | null>(null);
  const [draft, setDraft] = useState<Record<keyof Caps, string>>({
    marketingDailyCap: "",
    operationalDailyCap: "",
    operationalRecipientDailyCap: "",
  });
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isOwner = usePlatformMay()("owner");
  const url = `/api/platform/stores/${encodeURIComponent(storeSlug)}/messaging-caps`;

  const load = useCallback(async () => {
    try {
      const result = await api<{ caps: Caps }>(url);
      setCaps(result.caps);
      setDraft({
        marketingDailyCap: String(result.caps.marketingDailyCap),
        operationalDailyCap: String(result.caps.operationalDailyCap),
        operationalRecipientDailyCap: String(result.caps.operationalRecipientDailyCap),
      });
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof ApiError ? error.message : "تعذر تحميل سقوف الرسائل.");
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  const parsed = Object.fromEntries(
    FIELDS.map((field) => [field.key, wholeNumber(draft[field.key])])
  ) as Record<keyof Caps, number | null>;
  // An emptied box is no number, not a zero.
  const valid = FIELDS.every(({ key, min, max }) => {
    const value = parsed[key];
    return value !== null && value >= min && value <= max;
  });
  const dirty = caps !== null && FIELDS.some((field) => parsed[field.key] !== caps[field.key]);

  async function save() {
    if (!valid || !dirty) return;
    setBusy(true);
    setFailure(null);
    setNotice(null);
    try {
      const result = await api<{ caps: Caps }>(url, {
        method: "PUT",
        body: JSON.stringify(parsed),
      });
      setCaps(result.caps);
      setNotice("حُفظت السقوف. تسري على الرسائل من الآن دون نشر.");
    } catch (error) {
      setFailure(error instanceof ApiError ? error.message : "تعذر حفظ السقوف.");
    } finally {
      setBusy(false);
    }
  }

  if (!caps && failure) return <NotRead why={failure} onRetry={() => void load()} />;
  if (!caps)
    return (
      <LoadingLine className="mt-3 text-xs">جارٍ تحميل سقوف الرسائل…</LoadingLine>
    );

  return (
    <Card as="section" look="sm line" className="mt-3" data-testid="store-messaging-caps">
      <h3 className="flex items-center gap-2 text-sm font-black text-codiq-text">
        <Gauge className="h-4 w-4 text-codiq-accent" />
        سقوف الرسائل اليومية
      </h3>
      <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
        تُشدّ على متجرٍ بعينه دون نشر. فوق أيّ سقفٍ تُؤجَّل الرسالة إلى الغد ولا تُحذف.
      </p>
      {failure ? (
        <p role="alert" className="mt-3 flex items-center gap-2 text-xs text-codiq-danger">
          <CircleAlert className="h-4 w-4 shrink-0" />
          {failure}
        </p>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {FIELDS.map((field) => (
          <label key={field.key} className="space-y-1">
            <span className="block text-xs font-bold text-codiq-text-secondary">
              {field.label}
            </span>
            <TextField
              inputMode="numeric"
              data-testid={`caps-${field.key}`}
              value={draft[field.key]}
              disabled={!isOwner}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  [field.key]: integerPart(event.target.value).replace(/\D/g, ""),
                }));
                setNotice(null);
              }}
            />
            <span className="block text-[11px] leading-4 text-codiq-text-muted">
              {field.hint} ({num(field.min)}–{num(field.max)})
            </span>
          </label>
        ))}
      </div>
      {notice ? (
        <p role="status" className="mt-3 text-xs font-bold text-codiq-success">
          {notice}
        </p>
      ) : null}
      {isOwner ? (
        <Button
          type="button"
          size="sm"
          data-testid="caps-save"
          disabled={busy || !valid || !dirty}
          onClick={() => void save()}
          className="mt-3 h-9 px-4 text-xs font-bold"
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "حفظ السقوف"}
        </Button>
      ) : null}
    </Card>
  );
}
