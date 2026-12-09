/**
 * Two switches on how a store reaches people: may a stranger buy without an
 * account, and (ق-286) may search engines list the store. A new store starts
 * hidden from search; the merchant turns it on when the shop is ready.
 */
import { Search, UserRound } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { t } from "@/i18n";
import { Card, useSection, type Settings } from "./kit";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };

function Failure({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="mt-2 text-xs font-bold text-codiq-danger">
      {error}
    </p>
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

export function CheckoutCard(props: CardProps) {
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
export function SearchIndexingCard(props: CardProps) {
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
