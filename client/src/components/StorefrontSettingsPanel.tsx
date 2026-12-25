/**
 * ق-199/ق-198/ق-204/ق-210/ق-211/م-2 — where a merchant shapes what his shoppers see, on the two
 * pages ق-407 names. «شكل المتجر»: identity, the colour and font, the announcement strip, the
 * large slides in BOTH placements, the home sections, contact, social handles, and whether a
 * stranger may buy without an account. «الصفحات والسياسات»: the written policies and his own
 * footer pages. Every field is a key in the storefront's `public-config`, and the
 * storefront-config guard holds the two lists equal.
 *
 * Each card saves on its own: the server reads an absent field as «leave it», so a merchant who
 * only fixes his phone number sends only that. ج-9 added «رسالة بعد الطلب» (OrderThanksCard).
 */
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { failureText } from "@/lib/dashboard-api";
import { AnnouncementCard } from "./storefront-settings/AnnouncementCard";
import { BannersCard } from "./storefront-settings/BannersCard";
import { ContactCard } from "./storefront-settings/ContactCard";
import { IdentityCard } from "./storefront-settings/IdentityCard";
import { call, type Settings } from "./storefront-settings/kit";
import { LegalCard } from "./storefront-settings/LegalCard";
import { OrderThanksCard } from "./storefront-settings/OrderThanksCard";
import { PagesCard } from "./storefront-settings/PagesCard";
import { PoliciesCard } from "./storefront-settings/PoliciesCard";
import { ReachCards } from "./storefront-settings/ReachCards";
import { SectionsCard } from "./storefront-settings/SectionsCard";
import { SocialCard } from "./storefront-settings/SocialCard";
import { ThemeCard } from "./storefront-settings/ThemeCard";

type CardProps = { settings: Settings; base: string; onSaved: (next: Settings) => void };

function StoreSettings(props: {
  storeSlug?: string;
  testId: string;
  cards: (card: CardProps, storeSlug: string) => ReactNode;
}) {
  const { storeSlug } = props;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/storefront`
    : null;
  const latest = useLatestOnly();
  const load = useCallback(() => {
    if (!base) return;
    setError(null);
    void latest(call<{ storefront: Settings }>(base))
      .then((result) => setSettings(result.storefront))
      .catch((caught) => setError(failureText(caught)));
  }, [base, latest]);
  useEffect(load, [load]);
  if (!storeSlug || !base)
    return <p className="text-sm text-codiq-text-muted">اختر متجراً لتحرير واجهته.</p>;
  if (error) return <NotRead why={error} onRetry={load} />;
  if (!settings) return <LoadingLine>جارٍ تحميل واجهة المتجر…</LoadingLine>;
  const storeUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/store/${storeSlug}`
      : `/store/${storeSlug}`;
  return (
    <div className="max-w-[960px] space-y-5" data-testid={props.testId}>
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
      {props.cards({ settings, base, onSaved: setSettings }, storeSlug)}
    </div>
  );
}

/** «شكل المتجر». */
export const StorefrontSettingsPanel = ({ storeSlug }: { storeSlug?: string }) => (
  <StoreSettings
    storeSlug={storeSlug}
    testId="storefront-settings"
    cards={(card, slug) => (
      <>
        <IdentityCard {...card} />
        <ThemeCard {...card} />
        <AnnouncementCard {...card} />
        <OrderThanksCard {...card} />
        <BannersCard storeSlug={slug} />
        <SectionsCard {...card} />
        <ContactCard {...card} />
        <LegalCard {...card} />
        <SocialCard {...card} />
        <ReachCards {...card} />
      </>
    )}
  />
);

/** «الصفحات والسياسات». */
export const StorePagesPanel = ({ storeSlug }: { storeSlug?: string }) => (
  <StoreSettings
    storeSlug={storeSlug}
    testId="store-pages"
    cards={(card) => (
      <>
        <PoliciesCard {...card} />
        <PagesCard {...card} />
      </>
    )}
  />
);
