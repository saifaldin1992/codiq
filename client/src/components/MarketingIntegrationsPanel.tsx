/**
 * codiq phase 20B-3 — «التكاملات» (D-26): ad pixels configuration.
 * Guarded server-side by settings.manage; ids are STRICTLY format-validated on
 * the server (Meta digits 5–20, TikTok A-Z/0-9 10–30, GA4 G-XXXX…, Snap a UUID) — anything
 * else is a 422 and nothing is stored. Pixels are injected in the STOREFRONT
 * only (StorefrontProvider), never in any dashboard, and only after the
 * merchant flips the enable switch here — and after the shopper accepts the cookie bar (H-5).
 */
import { LoaderCircle, Megaphone, RefreshCw, Save, ShieldAlert, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { dashboardFetch } from "@/lib/dashboard-api";
import { arIntegrations } from "@/i18n/ar-integrations";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { useTyped } from "@/lib/use-typed";
import { usePlanSwitches } from "@/lib/plan-switches";
import { IconTile } from "@/components/ui/icon-tile";
import { Card } from "@/components/ui/card";
import { AdsCatalogCard } from "@/components/pixels/ads-catalog-card";
import { MetaPurchasesCard } from "@/components/pixels/meta-purchases-card";
import {
  anyPixelOpen,
  NO_PIXELS,
  openPixels,
  PixelFields,
  type PixelSettings as Settings,
} from "@/components/pixels/pixel-fields";

const api = <T,>(url: string, init?: RequestInit) => dashboardFetch<T>(url, init);

export function MarketingIntegrationsPanel({ storeSlug }: { storeSlug?: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [draft, setDraft] = useTyped<Settings>(settings ?? NO_PIXELS);
  const write = (patch: Partial<Settings>) => setDraft({ ...draft, ...patch });
  const [busy, setBusy] = useState(false);
  const plan = usePlanSwitches(storeSlug);
  const shut = !anyPixelOpen(plan);
  const [message, setMessage] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/marketing/integrations`
    : null;

  const refresh = useCallback(async () => {
    if (!base) return;
    try {
      const data = await api<{ settings: Settings }>(base);
      setSettings(data.settings);
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر تحميل إعدادات التكاملات.");
    }
  }, [base]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!base) return;
    setBusy(true);
    setMessage(null);
    try {
      const data = await api<{ settings: Settings }>(base, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...openPixels(plan, draft),
          isEnabled: draft.isEnabled,
        }),
      });
      setSettings(data.settings);
      setMessage("حُفظت إعدادات البكسلات. تعمل في متجرك حين تفعّلها.");
      setFailure(null);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "تعذر حفظ الإعدادات.");
    } finally {
      setBusy(false);
    }
  }

  if (!storeSlug)
    return (
      <div
        className="rounded-[24px] border border-codiq-danger-border bg-codiq-danger-soft p-6 text-sm leading-7 text-codiq-danger-hover"
      >
        <ShieldAlert className="mb-3 h-6 w-6" />
        اختر متجرًا من «متاجري» قبل إدارة التكاملات.
      </div>
    );
  if (!settings)
    return failure ? (
      <NotRead why={failure} testId="integrations-error" onRetry={() => void refresh()} />
    ) : (
      <LoadingSkeleton label="جارٍ تحميل إعدادات التكاملات…" boxed />
    );

  return (
    <div className="max-w-[860px] space-y-5">
      <Notice tone="danger" testId="integrations-error">{failure}</Notice>
      <Notice tone="success" testId="integrations-notice">{message}</Notice>
      <Card as="form" look="xl" onSubmit={save} className="space-y-5">
        <div className="flex items-center gap-3">
          <IconTile icon={Megaphone} />
          <div>
            <h2 className="font-bold text-codiq-text">البكسلات الإعلانية</h2>
            <p className="mt-1 text-xs leading-6 text-codiq-text-muted">
              {arIntegrations.intro}
            </p>
          </div>
        </div>
        <PixelFields storeSlug={storeSlug} plan={plan} draft={draft} write={write} />
        <label className="flex items-center justify-between rounded-2xl bg-codiq-surface-sunken px-4 py-3">
          <span className="text-sm font-bold text-codiq-text">
            شغّل البكسلات في متجري
          </span>
          <input
            data-testid="pixels-enabled-toggle"
            type="checkbox"
            className="h-5 w-5 accent-codiq-accent"
            checked={draft.isEnabled}
            disabled={shut}
            onChange={(event) => write({ isEnabled: event.target.checked })}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={busy || shut}
            type="submit"
            data-testid="pixels-save"
            className="bg-codiq-accent px-5"
          >
            {busy ? (
              <LoaderCircle className="ml-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="ml-2 h-4 w-4" />
            )}
            حفظ الإعدادات
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
          >
            <RefreshCw className="ml-1 h-3.5 w-3.5" />
            تحديث
          </Button>
        </div>
        <p className="flex items-start gap-2 rounded-2xl bg-codiq-neutral-soft px-4 py-3 text-xs leading-6 text-codiq-text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-codiq-accent" />
          نتأكّد من شكل كل رقم قبل حفظه، فلا يدخل متجرك شيء غير البكسل نفسه.
        </p>
      </Card>
      <MetaPurchasesCard
        storeSlug={storeSlug}
        plan={plan}
        pixelOn={settings.isEnabled && Boolean(settings.metaPixelId)}
      />
      <AdsCatalogCard storeSlug={storeSlug} plan={plan} />
    </div>
  );
}
