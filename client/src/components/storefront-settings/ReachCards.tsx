/**
 * Two switches on how a store reaches people: may a stranger buy without an
 * account, and (ق-286) may search engines list the store. A new store starts
 * hidden from search; the merchant turns it on when the shop is ready.
 */
import { Search, UserRound } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Card, useSection, type Settings } from "./kit";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };

function Outcome({ notice, error }: { notice: string | null; error: string | null }) {
  if (error)
    return (
      <p role="alert" className="mt-2 text-xs font-bold text-codiq-danger">
        {error}
      </p>
    );
  return notice ? (
    <p role="status" className="mt-2 text-xs font-bold text-codiq-success">
      {notice}
    </p>
  ) : null;
}

export function CheckoutCard({ settings, base, onSaved }: CardProps) {
  const { busy, notice, error, save } = useSection(base, onSaved);
  return (
    <Card
      icon={UserRound}
      title="خيارات الشراء"
      hint="هل يشتري الزبون من دون حساب؟ مفعّل افتراضياً: الزبون يكتب اسمه وهاتفه وعنوانه، ويمكنه لاحقاً اختيار كلمة مرور لحفظ طلباته."
      testId="storefront-checkout"
    >
      <label className="flex items-center gap-3 text-sm font-bold text-codiq-text-secondary">
        <Switch
          data-testid="guest-checkout-switch"
          checked={settings.guestCheckoutEnabled}
          disabled={busy}
          aria-label="السماح بالشراء كضيف"
          onCheckedChange={(checked) =>
            void save(
              { guestCheckoutEnabled: checked },
              checked ? "الشراء كضيف مفعّل." : "صار الطلب يتطلب حساباً."
            )
          }
        />
        {settings.guestCheckoutEnabled ? "الشراء كضيف مفعّل" : "الطلب يتطلب تسجيل الدخول"}
      </label>
      <Outcome notice={notice} error={error} />
    </Card>
  );
}

export function SearchIndexingCard({ settings, base, onSaved }: CardProps) {
  const { busy, notice, error, save } = useSection(base, onSaved);
  const on = settings.searchIndexingEnabled;
  return (
    <Card
      icon={Search}
      title="الظهور في محركات البحث"
      hint="إن أطفأته يبقى متجرك يعمل لمن معه الرابط، لكنه لا يظهر في نتائج Google. المتجر الجديد مخفيّ حتى تفعّله."
      testId="storefront-search-indexing"
    >
      <label className="flex items-center gap-3 text-sm font-bold text-codiq-text-secondary">
        <Switch
          data-testid="search-indexing-switch"
          checked={on}
          disabled={busy}
          aria-label="إظهار متجري في نتائج البحث (Google)"
          onCheckedChange={(checked) =>
            void save(
              { searchIndexingEnabled: checked },
              checked
                ? "سيظهر متجرك في نتائج البحث بعد أن تزوره محركات البحث."
                : "لن يظهر متجرك في نتائج البحث."
            )
          }
        />
        {on ? "متجري يظهر في نتائج البحث (Google)" : "متجري مخفيّ عن نتائج البحث"}
      </label>
      <Outcome notice={notice} error={error} />
    </Card>
  );
}
