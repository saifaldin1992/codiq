/**
 * Two switches on how a store reaches people: may a stranger buy without an
 * account, and (ق-286) may search engines list the store. A new store starts
 * hidden from search; the merchant turns it on when the shop is ready.
 */
import { Search, ShieldCheck, UserRound } from "lucide-react";
import { TRUST_BADGES, type TrustBadge } from "@shared/storefront/trust-badges";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";
import { Notice } from "@/components/ui/notice";
import { Card, useSection, type Settings } from "./kit";
import { LandingCard } from "./LandingCard";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };

function Failure({ error }: { error: string | null }) {
  return error ? (
    <Notice tone="danger" size="sm" className="mt-2">{error}</Notice>
  ) : null;
}

type Switchable = "guestCheckoutEnabled" | "searchIndexingEnabled";

/** One on/off setting, its words read from the catalog under `storefront.<words>.*`. */
function SwitchCard({
  settings,
  base,
  onSaved,
  field,
  words,
  icon,
  testId,
  switchTestId,
}: CardProps & {
  field: Switchable;
  words: "guestCheckout" | "search";
  icon: typeof Search;
  testId: string;
  switchTestId: string;
}) {
  const { busy, error, save } = useSection(base, onSaved);
  const on = settings[field];
  const say = (part: "title" | "hint" | "switch" | "on" | "off" | "savedOn" | "savedOff") =>
    t(`storefront.${words}.${part}`);
  return (
    <Card icon={icon} title={say("title")} hint={say("hint")} testId={testId}>
      <label className="flex items-center gap-3 text-sm font-bold text-codiq-text-secondary">
        <Switch
          data-testid={switchTestId}
          checked={on}
          disabled={busy}
          aria-label={say("switch")}
          onCheckedChange={(checked) =>
            void save({ [field]: checked }, say(checked ? "savedOn" : "savedOff"))
          }
        />
        {say(on ? "on" : "off")}
      </label>
      <Failure error={error} />
    </Card>
  );
}

function CheckoutCard(props: CardProps) {
  return (
    <SwitchCard
      {...props}
      field="guestCheckoutEnabled"
      words="guestCheckout"
      icon={UserRound}
      testId="storefront-checkout"
      switchTestId="guest-checkout-switch"
    />
  );
}

/** ق-286: may search engines list the store? A new store starts hidden. */
function SearchIndexingCard(props: CardProps) {
  return (
    <SwitchCard
      {...props}
      field="searchIndexingEnabled"
      words="search"
      icon={Search}
      testId="storefront-search-indexing"
      switchTestId="search-indexing-switch"
    />
  );
}

/** م-5: which promises the shop makes on the strip above the storefront footer. */
function TrustBadgesCard(props: CardProps) {
  const { busy, error, save } = useSection(props.base, props.onSaved);
  const chosen = props.settings.trustBadges;
  const toggle = (badge: TrustBadge) => {
    const next = chosen.includes(badge)
      ? chosen.filter((entry) => entry !== badge)
      : TRUST_BADGES.filter((entry) => entry === badge || chosen.includes(entry));
    void save({ trustBadges: next });
  };
  return (
    <Card
      icon={ShieldCheck}
      title={t("storefront.trust.title")}
      hint={t("storefront.trust.hint")}
      testId="storefront-trust"
    >
      <div className="flex flex-wrap gap-2">
        {TRUST_BADGES.map((badge) => (
          <button
            key={badge}
            type="button"
            disabled={busy}
            aria-pressed={chosen.includes(badge)}
            data-testid={`trust-badge-${badge}`}
            onClick={() => toggle(badge)}
            className="rounded-full border border-codiq-border px-3 py-1.5 text-xs font-bold text-codiq-text-secondary aria-pressed:border-codiq-accent aria-pressed:bg-codiq-accent-soft aria-pressed:text-codiq-accent"
          >
            {t(`trustBadge.${badge}`)}
          </button>
        ))}
      </div>
      <Failure error={error} />
    </Card>
  );
}

/** The last four cards of «واجهة المتجر», in the order the panel shows them. */
export function ReachCards(props: CardProps) {
  return (
    <>
      <CheckoutCard {...props} />
      <LandingCard {...props} />
      <SearchIndexingCard {...props} />
      <TrustBadgesCard {...props} />
    </>
  );
}
