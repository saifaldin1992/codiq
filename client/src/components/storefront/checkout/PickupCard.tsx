/** ق-525 — how he gets his order: carried to him, or collected from the shop. */
import { Store } from "lucide-react";
import { FulfilmentChoice, PickupContact, ShopPlace } from "@/components/storefront/pickup";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { heading } from "./look";
import type { OrderView } from "./sums";

export function PickupCard({ order }: { order: OrderView }) {
  const { config, digitalOnly, draft, guestMode, pickup, setDraft, setPickup } = order;
  if (digitalOnly || !config?.pickup) return null;
  const choose = (chosen: boolean) => {
    setPickup(chosen);
    order.setPageError(null);
  };
  return (
    <>
      <FulfilmentChoice pickup={pickup} onChoose={choose} testId="checkout" />
      {pickup ? (
        <Card as="section" look="lg line" className="space-y-3">
          <div className="flex items-center gap-2">
            <Store className="h-5 w-5 text-codiq-accent" />
            <h2 className={heading}>{t("pickup.title")}</h2>
          </div>
          <p className="text-sm leading-6 text-codiq-text-muted">{t("pickup.lead")}</p>
          <ShopPlace place={{ ...config.pickup, addressLine: config.contact?.addressLine }} />
          {guestMode ? null : (
            <PickupContact
              contact={draft}
              onChange={({ recipientName, phoneContact }) =>
                setDraft((typed) => ({ ...typed, recipientName, phoneContact }))
              }
            />
          )}
        </Card>
      ) : null}
    </>
  );
}
