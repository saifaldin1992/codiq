/**
 * ق-483 — the store's offers on the customer's preferences: on or off by his own word. Where they
 * are not his to change from here, the switch is locked and the card says why.
 */
import { useState } from "react";
import { BellRing } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";
import { chooseMarketing } from "@/lib/marketing-choice";
import { errorMessage, type CustomerPreferences } from "@/lib/storefront-api";

export function MarketingCard(props: {
  slug: string;
  preferences: CustomerPreferences;
  onChange: (preferences: CustomerPreferences) => void;
}) {
  const { slug, preferences, onChange } = props;
  const { marketingOptIn, marketingChange } = preferences;
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const on = marketingChange !== "no_email" && Boolean(marketingOptIn.value);
  async function choose(optIn: boolean) {
    setBusy(true);
    setFailure(null);
    try {
      onChange((await chooseMarketing(slug, optIn)).preferences);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li
      className="rounded-[22px] bg-[var(--storefront-surface)] p-4 shadow-sm"
      data-testid="preference-marketing"
    >
      <label className="flex items-center justify-between gap-3 font-bold text-[var(--storefront-text)]">
        <span className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-[var(--storefront-accent)]" />
          {t("marketingChoice.title")}
        </span>
        <Switch
          checked={on}
          disabled={busy || marketingChange !== "free"}
          onCheckedChange={(next) => void choose(next)}
          data-testid="marketing-switch"
          className="data-[state=checked]:bg-[var(--storefront-accent)]"
        />
      </label>
      <p className="mt-1 text-sm text-[var(--storefront-text)]">
        {t(on ? "marketingChoice.on" : "marketingChoice.off")}
      </p>
      <p className="mt-1 text-xs text-[var(--storefront-muted)]">
        {t(`marketingChoice.${marketingChange}`)}
      </p>
      <Notice tone="danger" size="sm" className="mt-2">
        {failure}
      </Notice>
    </li>
  );
}
