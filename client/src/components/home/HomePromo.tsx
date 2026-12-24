import { LayoutTemplate, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HomeView } from "./merchant-home";

/** What is new in the store's own screens, until the merchant closes it. */
export function HomePromo({
  view: { promo, dismissPromo, navigate, dashboard },
}: {
  view: HomeView;
}) {
  return promo ? (
    <div
      data-testid="home-promo"
      className="relative overflow-hidden rounded-[24px] border border-codiq-accent-soft bg-[linear-gradient(120deg,var(--codiq-accent-soft),var(--codiq-surface))] p-5"
    >
      <button
        type="button"
        aria-label="إخفاء إعلان واجهة المتجر"
        onClick={dismissPromo}
        className="absolute left-3 top-3 rounded-full p-1 text-codiq-text-muted hover:bg-codiq-surface/70"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="inline-flex items-center gap-1.5 rounded-full bg-codiq-surface px-2.5 py-1 text-[11px] font-bold text-codiq-accent">
        <Sparkles className="h-3.5 w-3.5" />
        وصل للتو
      </p>
      <h2 className="mt-3 text-lg font-black text-codiq-text">واجهة متجرك… بنسخة جديدة</h2>
      <p className="mt-1 max-w-2xl text-sm leading-7 text-codiq-text-secondary">
        ارفع صورك الكبيرة، اكتب إعلانك، رتّب أقسام الرئيسية، أضف تواصلك وسياساتك — وكل تعديل يظهر في
        متجرك فوراً.
      </p>
      <Button
        type="button"
        className="mt-4 bg-codiq-accent hover:bg-codiq-accent-hover"
        onClick={() => navigate(dashboard("/settings/storefront"))}
      >
        <LayoutTemplate className="ml-2 h-4 w-4" />
        خلّينا نجرّب
      </Button>
    </div>
  ) : null;
}
