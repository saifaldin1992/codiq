/**
 * ق-199/ق-198/ق-204/ق-210/ق-211/م-2 — «واجهة المتجر»: the ONE screen where a merchant shapes
 * what his shoppers see. Identity, the colour and font, the announcement strip, the large slides
 * in BOTH placements, the home sections, contact, social handles, the written policies, his own
 * footer pages, and whether a stranger may buy without an account. Every field is a key in the
 * storefront's `public-config`, and the storefront-config guard holds the two lists equal.
 *
 * Each card saves on its own: the server reads an absent field as «leave it», so a merchant who
 * only fixes his phone number sends only that. ج-9 added «رسالة بعد الطلب» (OrderThanksCard).
 */
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { LoadingLine } from "@/components/ui/loading-line";
import { AnnouncementCard } from "./storefront-settings/AnnouncementCard";
import { BannersCard } from "./storefront-settings/BannersCard";
import { ContactCard } from "./storefront-settings/ContactCard";
import { IdentityCard } from "./storefront-settings/IdentityCard";
import { call, type Settings } from "./storefront-settings/kit";
import { OrderThanksCard } from "./storefront-settings/OrderThanksCard";
import { PagesCard } from "./storefront-settings/PagesCard";
import { PoliciesCard } from "./storefront-settings/PoliciesCard";
import { ReachCards } from "./storefront-settings/ReachCards";
import { SectionsCard } from "./storefront-settings/SectionsCard";
import { SocialCard } from "./storefront-settings/SocialCard";
import { ThemeCard } from "./storefront-settings/ThemeCard";

export function StorefrontSettingsPanel({ storeSlug }: { storeSlug?: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/storefront`
    : null;
  useEffect(() => {
    if (!base) return;
    let cancelled = false;
    call<{ storefront: Settings }>(base)
      .then((result) => {
        if (!cancelled) setSettings(result.storefront);
      })
      .catch((caught) => {
        if (!cancelled)
          setError(caught instanceof Error ? caught.message : "تعذر تحميل واجهة المتجر.");
      });
    return () => {
      cancelled = true;
    };
  }, [base]);
  if (!storeSlug || !base)
    return <p className="text-sm text-codiq-text-muted">اختر متجراً لتحرير واجهته.</p>;
  if (error)
    return (
      <div
        role="alert"
        className="rounded-2xl border border-codiq-danger-border bg-codiq-danger-soft p-4 text-sm text-codiq-danger"
      >
        {error}
      </div>
    );
  if (!settings) return <LoadingLine>جارٍ تحميل واجهة المتجر…</LoadingLine>;
  const storeUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/store/${storeSlug}`
      : `/store/${storeSlug}`;
  return (
    <div className="max-w-[960px] space-y-5" data-testid="storefront-settings">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-codiq-border bg-codiq-accent-soft px-5 py-4">
        <p className="text-sm leading-6 text-codiq-text-secondary">
          كل ما تحفظه هنا يظهر في متجرك فوراً. افتحه في تبويب آخر وقارن.
        </p>
        <a
          href={storeUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-codiq-surface px-3 py-2 text-sm font-bold text-codiq-accent shadow-sm hover:bg-codiq-surface"
        >
          <ExternalLink className="h-4 w-4" />
          افتح المتجر
        </a>
      </div>
      <IdentityCard settings={settings} base={base} onSaved={setSettings} />
      <ThemeCard settings={settings} base={base} onSaved={setSettings} />
      <AnnouncementCard settings={settings} base={base} onSaved={setSettings} />
      <OrderThanksCard settings={settings} base={base} onSaved={setSettings} />
      <BannersCard storeSlug={storeSlug} />
      <SectionsCard settings={settings} base={base} onSaved={setSettings} />
      <ContactCard settings={settings} base={base} onSaved={setSettings} />
      <SocialCard settings={settings} base={base} onSaved={setSettings} />
      <PoliciesCard settings={settings} base={base} onSaved={setSettings} />
      <PagesCard settings={settings} base={base} onSaved={setSettings} />
      <ReachCards settings={settings} base={base} onSaved={setSettings} />
    </div>
  );
}
