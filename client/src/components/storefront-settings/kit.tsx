/**
 * The pieces every «واجهة المتجر» card shares: the settings the server returns,
 * the card frame, and `useSection` — one card saves only its own fields.
 */
import { useState } from "react";
import type { Palette } from "lucide-react";
import { dashboardApi, dashboardFetch } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { t } from "@/i18n";
import type { HomeSection } from "@/lib/storefront-api";
import type { TrustBadge } from "@shared/storefront/trust-badges";
import type { StoreFont } from "@shared/storefront/theme";

/** ق-211: a page the merchant wrote himself, linked from «روابط مهمة» in the footer. */
export type LandingMode = "off" | "all" | "selected";
export type CustomPage = { slug: string; title: string; body: string };
export type Settings = {
  storeSlug: string;
  /** ق-286: may search engines list the store? */
  searchIndexingEnabled: boolean;
  name: string;
  logo: { url: string; byteSize: number } | null;
  headline: string | null;
  subline: string | null;
  announcementEnabled: boolean;
  announcementText: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  supportWhatsapp: string | null;
  addressLine: string | null;
  city: string | null;
  socialFacebook: string | null;
  socialInstagram: string | null;
  socialX: string | null;
  socialTiktok: string | null;
  socialSnapchat: string | null;
  socialYoutube: string | null;
  policyReturn: string | null;
  policyPrivacy: string | null;
  policyDelivery: string | null;
  customPages: CustomPage[];
  guestCheckoutEnabled: boolean;
  /** م-1: the ad landing template. */
  productLandingMode: LandingMode;
  homeSections: HomeSection[];
  /** م-5: the promises on the trust strip. */
  trustBadges: TrustBadge[];
  /** م-2: the store's colour (null: the platform's own) and font. */
  themeAccent: string | null;
  themeFont: StoreFont;
  /** ج-9: the merchant's words after an order. */
  orderThanksText: string | null;
};

/** A string body is JSON; a FormData upload (the logo, the slides) sets its own type. */
export function call<T>(url: string, init?: RequestInit): Promise<T> {
  return typeof init?.body === "string" ? dashboardApi<T>(url, init) : dashboardFetch<T>(url, init);
}

const card = "rounded-[24px] border border-codiq-border bg-codiq-surface p-5 shadow-sm sm:p-6";

export function Card({
  icon: Icon,
  title,
  hint,
  children,
  testId,
}: {
  icon: typeof Palette;
  title: string;
  hint: string;
  children: React.ReactNode;
  testId: string;
}) {
  return (
    <section data-testid={testId} className={card}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Icon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-base font-black text-codiq-text">{title}</h2>
          <p className="mt-0.5 text-xs leading-6 text-codiq-text-muted">{hint}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** One card = one PUT of only its own fields. Success is a toast; a failure stays on the card. */
export function useSection(base: string, onSaved: (settings: Settings) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (payload: Record<string, unknown>, done: string = t("storefront.saved")) => {
    setBusy(true);
    setError(null);
    try {
      const result = await call<{ storefront: Settings }>(base, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      onSaved(result.storefront);
      notifyDone(done);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("storefront.saveFailed"));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}
