/** ق-525 — «استلام من المتجر», the same on a store's checkout and the market's. */
import { MapPin, Store, Truck } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { mapLink } from "@/lib/map-link";

type ChoiceProps = { pickup: boolean; onChoose: (pickup: boolean) => void; testId: string };

export function FulfilmentChoice({ pickup, onChoose, testId }: ChoiceProps) {
  const ways = [
    { id: "delivery", label: t("pickup.delivery"), Icon: Truck, on: !pickup },
    { id: "pickup", label: t("pickup.self"), Icon: Store, on: pickup },
  ];
  return (
    <section
      role="radiogroup"
      aria-label={t("pickup.how")}
      className="grid grid-cols-2 gap-2"
      data-testid={`${testId}-fulfilment`}
    >
      {ways.map(({ id, label, Icon, on }) => (
        <Chip
          key={id}
          on={on}
          role="radio"
          className="py-3 text-sm"
          onClick={() => onChoose(id === "pickup")}
          data-testid={`${testId}-${id}`}
        >
          <Icon className="h-4 w-4" /> {label}
        </Chip>
      ))}
    </section>
  );
}

type Place = { latitude: number; longitude: number; addressLine?: string | null };

/** Where the shop is: its address in words, and the map. */
export function ShopPlace({ place }: { place: Place }) {
  return (
    <div className="space-y-1 text-sm leading-6" data-testid="pickup-place">
      {place.addressLine ? <p className="font-bold text-codiq-text">{place.addressLine}</p> : null}
      <a
        href={mapLink(place)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 font-bold text-codiq-accent"
      >
        <MapPin className="h-4 w-4" />
        {t("pickup.map")}
      </a>
    </div>
  );
}

export type Contact = { recipientName: string; phoneContact: string };
type ContactProps = { contact: Contact; onChange: (contact: Contact) => void };

/** The two things a store needs of whoever comes: his name, and a number to call. */
export function PickupContact({ contact, onChange }: ContactProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1.5 text-sm font-bold text-codiq-text-secondary">
        {t("pickup.name")}
        <TextField
          data-testid="pickup-name"
          value={contact.recipientName}
          onChange={(event) => onChange({ ...contact, recipientName: event.target.value })}
          autoComplete="name"
          maxLength={240}
          required
        />
      </label>
      <label className="space-y-1.5 text-sm font-bold text-codiq-text-secondary">
        {t("pickup.phone")}
        <TextField
          data-testid="pickup-phone"
          value={contact.phoneContact}
          onChange={(event) => onChange({ ...contact, phoneContact: event.target.value })}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          required
        />
      </label>
    </div>
  );
}
