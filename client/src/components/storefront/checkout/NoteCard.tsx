import { SecondPhone } from "@/components/storefront/order-terms";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { heading } from "./look";
import type { OrderView } from "./sums";
import { t } from "@/i18n";

/** ق-526: the boxes the merchant switched on; one that is off is nowhere on the page. */
export function AskedBoxes({ order }: { order: OrderView }) {
  const { config, secondPhone, setSecondPhone } = order;
  return (
    <>
      {config?.asksSecondPhone ? (
        <Card as="section" look="lg line">
          <SecondPhone value={secondPhone} onChange={setSecondPhone} />
        </Card>
      ) : null}
      {config?.asksNote ? <NoteCard order={order} /> : null}
    </>
  );
}

/** PG-5 (ق-73): a line for the courier. */
function NoteCard({ order: { note, pickup, setNote } }: { order: OrderView }) {
  return (
    <Card as="section" look="lg line">
      <label htmlFor="checkout-note" className={heading}>
        {t(pickup ? "pickup.note" : "pickup.noteCourier")}{" "}
        <span className="text-xs font-bold text-codiq-text-muted">(اختياري)</span>
      </label>
      {pickup ? null : (
        <p className="mt-1 text-xs leading-6 text-codiq-text-muted">
          مثل: اتصل قبل الوصول · الشقة فوق الصيدلية · هدية، لا تضع الفاتورة.
        </p>
      )}
      <TextAreaField
        id="checkout-note"
        data-testid="checkout-note"
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, 500))}
        rows={3}
        maxLength={500}
        className="mt-3 resize-y leading-6"
        placeholder={pickup ? undefined : "اكتب ما يحتاج المندوب معرفته…"}
      />
      <p className="mt-1 text-[11px] text-codiq-text-muted">
        {t("count.of", { n: note.length, max: 500 })}
      </p>
    </Card>
  );
}
