/**
 * Ideas study م-1 — the ad landing template: off, on every product, or on the products the
 * merchant marks. A shopper an ad brings has no account, so switching it on while guest
 * checkout is off asks the merchant to agree to open guest checkout with it, and saves both.
 */
import { useState } from "react";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { Notice } from "@/components/ui/notice";
import { Card, useSection, type LandingMode, type Settings } from "./kit";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };
const MODES: LandingMode[] = ["off", "all", "selected"];

function ModePicker({ shown, busy, choose }: PickerProps) {
  return (
    <>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={shown === mode}
            disabled={busy}
            data-testid={`landing-mode-${mode}`}
            onClick={() => choose(mode)}
            className="rounded-full border border-codiq-border px-3 py-1.5 text-xs font-bold text-codiq-text-secondary aria-checked:border-codiq-accent aria-checked:bg-codiq-accent-soft aria-checked:text-codiq-accent"
          >
            {t(`landing.mode.${mode}`)}
          </button>
        ))}
      </div>
      {shown === "selected" ? (
        <p className="mt-2 text-xs text-codiq-text-muted">{t("landing.mode.selectedHint")}</p>
      ) : null}
    </>
  );
}
type PickerProps = { shown: LandingMode; busy: boolean; choose: (mode: LandingMode) => void };

/** Guest checkout is off: the merchant agrees to open it, and both are saved together. */
function GuestConsent({ busy, onEnable }: { busy: boolean; onEnable: () => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-codiq-surface-sunken p-3 text-xs">
      <p className="leading-6 text-codiq-text-secondary">{t("landing.guest.needed")}</p>
      <label className="flex items-center gap-2 font-bold">
        <input
          type="checkbox"
          data-testid="landing-guest-agree"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          className="h-4 w-4 accent-codiq-accent"
        />
        {t("landing.guest.agree")}
      </label>
      <Button
        type="button"
        size="sm"
        data-testid="landing-enable"
        disabled={!agreed || busy}
        onClick={onEnable}
      >
        {t("landing.enable")}
      </Button>
    </div>
  );
}

export function LandingCard({ settings, base, onSaved }: CardProps) {
  const { busy, error, save } = useSection(base, onSaved);
  const [pending, setPending] = useState<LandingMode | null>(null);
  const current = settings.productLandingMode;
  const choose = (mode: LandingMode) => {
    setPending(null);
    if (mode === current) return;
    if (mode !== "off" && !settings.guestCheckoutEnabled) setPending(mode);
    else void save({ productLandingMode: mode }, t("landing.saved"));
  };
  const enableWithGuest = async () => {
    if (!pending) return;
    await save({ productLandingMode: pending, guestCheckoutEnabled: true }, t("landing.saved"));
    setPending(null);
  };
  return (
    <Card
      icon={Megaphone}
      title={t("landing.settings.title")}
      hint={t("landing.settings.hint")}
      testId="storefront-landing"
    >
      <ModePicker shown={pending ?? current} busy={busy} choose={choose} />
      {pending ? <GuestConsent busy={busy} onEnable={() => void enableWithGuest()} /> : null}
      {error ? (
        <Notice tone="danger" size="sm" className="mt-2">{error}</Notice>
      ) : null}
    </Card>
  );
}
