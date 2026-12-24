/**
 * ق-251 (المرحلة 29-3) — «تفضيلاتي»: what applies to this customer in this
 * shop and who decided it. Marketing mail is his own last word (a switch here,
 * ق-483, and the unsubscribe link in every message); guest checkout and loyalty
 * are the shop's and the platform's, shown so «why can't I…» has an answer.
 */
import "@/i18n/for-customer-account"; // first: its words
import { useCallback, useEffect, useState } from "react";
import { Gift, SlidersHorizontal, UserRoundCheck } from "lucide-react";
import { useStorefront } from "@/components/StorefrontProvider";
import { ErrorState, LoadingState } from "@/components/StorefrontStates";
import { errorMessage, storefrontApi, type CustomerPreferences } from "@/lib/storefront-api";
import { MarketingCard } from "@/components/storefront/marketing-card";
import { SignInFirst } from "@/components/storefront/sign-in-first";
import { t } from "@/i18n";
import { BirthdayCard } from "@/components/storefront/birthday-card";
import { StorePushCard } from "@/components/push/PushCard";
import { DeleteStoreAccount } from "@/components/storefront/DeleteStoreAccount";

const SOURCE_TEXT: Record<string, string> = {
  default: "الإعداد الافتراضيّ",
  platform: "قرار المنصّة",
  plan: "باقة المتجر",
  merchant: "قرار صاحب المتجر",
  store: "إعداد المتجر",
  customer: "اختيارك أنت",
};

export default function CustomerPreferencesPage() {
  const { slug, customer, loading } = useStorefront();
  const [preferences, setPreferences] = useState<CustomerPreferences | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const signedIn = Boolean(customer);
  const load = useCallback(() => {
    setFailure(null);
    storefrontApi.preferences(slug).then(
      (payload) => setPreferences(payload.preferences),
      (error) => setFailure(errorMessage(error))
    );
  }, [slug]);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  if (!loading && !signedIn)
    return <SignInFirst storeSlug={slug} title="تفضيلاتي" why={t("marketingChoice.signIn")} />;
  if (failure) return <ErrorState message={failure} retry={load} />;
  if (!preferences) return <LoadingState />;

  const rows = [
    {
      icon: UserRoundCheck,
      title: "الشراء دون حساب",
      entry: preferences.guestCheckout,
      on: "يمكن إتمام الطلب دون تسجيل",
      off: "هذا المتجر يطلب حساباً لإتمام الطلب",
      hint: "يقرّره المتجر أو المنصّة.",
    },
    {
      icon: Gift,
      title: "نقاط الولاء",
      entry: preferences.loyalty,
      on: "تكسب نقاطاً على طلباتك",
      off: "لا نقاط ولاء في هذا المتجر الآن",
      hint: "يقرّره المتجر أو المنصّة.",
    },
  ];

  return (
    <section className="space-y-4" data-testid="customer-preferences">
      <h1 className="flex items-center gap-2 text-xl font-black text-[var(--storefront-text)]">
        <SlidersHorizontal className="h-5 w-5 text-[var(--storefront-accent)]" />
        تفضيلاتي
      </h1>
      <p className="text-sm leading-6 text-[var(--storefront-muted)]">
        ما ينطبق عليك في هذا المتجر، ومن قرّره.
      </p>
      <ul className="space-y-3">
        <MarketingCard slug={slug} preferences={preferences} onChange={setPreferences} />
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <li
              key={row.title}
              className="rounded-[22px] bg-[var(--storefront-surface)] p-4 shadow-sm"
              data-testid={`preference-${row.title}`}
            >
              <p className="flex items-center gap-2 font-bold text-[var(--storefront-text)]">
                <Icon className="h-4 w-4 text-[var(--storefront-accent)]" />
                {row.title}
              </p>
              <p className="mt-1 text-sm text-[var(--storefront-text)]">
                {row.entry.value ? row.on : row.off}{" "}
                <span className="mr-2 rounded-full bg-[var(--storefront-accent-soft)] px-2 py-0.5 text-[11px] font-bold text-codiq-accent-on-soft">
                  {SOURCE_TEXT[row.entry.source] ?? row.entry.sourceLabel}
                </span>
              </p>
              <p className="mt-1 text-xs text-[var(--storefront-muted)]">{row.hint}</p>
            </li>
          );
        })}
        <BirthdayCard slug={slug} />
      </ul>
      <StorePushCard slug={slug} />
      <DeleteStoreAccount />
    </section>
  );
}
