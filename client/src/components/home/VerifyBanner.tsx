/** The «verify your store» banner of the merchant's home — moved out of MerchantHome.tsx (ج-3). */
import { BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

export function VerifyBanner({ onComplete }: { onComplete: () => void }) {
  return (
    <div
      data-testid="home-verify-banner"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-codiq-border bg-codiq-warning-soft px-4 py-3 text-sm"
    >
      <div className="flex items-center gap-2 text-codiq-warning">
        <BadgeCheck className="h-5 w-5" />
        <span className="font-bold">{t("home.verify.title")}</span>
        <span className="text-codiq-text-secondary">{t("home.verify.body")}</span>
      </div>
      <Button
        type="button"
        size="sm"
        className="rounded-xl bg-codiq-accent hover:bg-codiq-accent-hover"
        onClick={onComplete}
      >
        {t("home.verify.action")}
      </Button>
    </div>
  );
}
