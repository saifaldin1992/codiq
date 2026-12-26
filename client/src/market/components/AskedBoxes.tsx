/** ق-526 — the boxes this store's merchant switched on, in the market's checkout. */
import { SecondPhone } from "@/components/storefront/order-terms";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { t } from "@/i18n";
import type { Summary } from "../use-checkout-summary";

type Asked = { note: string; secondPhone: string };
export const NOTHING_ASKED: Asked = { note: "", secondPhone: "" };

/** As the order carries them: an empty box is not sent. */
export const askedIn = ({ note, secondPhone }: Asked) => ({
  note: note.trim() || null,
  secondPhone: secondPhone.trim() || null,
});

type Props = { store?: Summary["store"]; asked: Asked; onChange: (asked: Asked) => void };

export function AskedBoxes({ store, asked, onChange }: Props) {
  if (!store?.asksNote && !store?.asksSecondPhone) return null;
  return (
    <Card as="section" look="md" className="space-y-3">
      {store.asksSecondPhone ? (
        <SecondPhone
          value={asked.secondPhone}
          onChange={(secondPhone) => onChange({ ...asked, secondPhone })}
        />
      ) : null}
      {store.asksNote ? (
        <TextAreaField
          value={asked.note}
          onChange={(event) => onChange({ ...asked, note: event.target.value })}
          maxLength={470}
          rows={2}
          placeholder={t("marketCheckout.note")}
          aria-label={t("marketCheckout.note")}
          data-testid="market-checkout-note"
        />
      ) : null}
    </Card>
  );
}
