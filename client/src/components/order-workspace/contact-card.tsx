/**
 * ق-473 — the step before packing: the store calls the customer and presses what came of it. The
 * order may move on without it; the mark tells who still has to be called.
 */
import { useState } from "react";
import { Check, Clock, PhoneCall, PhoneMissed } from "lucide-react";
import { CONTACT_MARKS, type ContactMark } from "@shared/orders/contact-marks";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { numberFormat } from "@/lib/locale";
import { ContactBadge, lastInARow, type Contact } from "./contact";
import { api, basePath, formatDate, type Order, type Scope } from "./shared";

const ICONS = { confirmed: Check, no_answer: PhoneMissed, postponed: Clock };

type Props = {
  order: Order;
  scope: Extract<Scope, { kind: "merchant" }>;
  write: (send: () => Promise<{ order: Partial<Order> }>) => Promise<boolean>;
};

export function ContactCard({ order, scope, write }: Props) {
  const [pending, setPending] = useState<ContactMark | null>(null);
  if (!order.contact?.waits) return null;
  const { marks } = order.contact;
  const last = marks[marks.length - 1];
  async function press(mark: ContactMark) {
    setPending(mark);
    await write(() =>
      api(`${basePath(scope)}/${order.id}/contact-marks`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mark }),
      })
    );
    setPending(null);
  }
  return (
    <div
      data-testid="order-contact"
      className="mt-3 rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <PhoneCall className="h-4 w-4 text-codiq-accent" />
        <h3 className="text-sm font-bold text-codiq-text-secondary">{t("orderContact.title")}</h3>
        <ContactBadge mark={last?.mark ?? "none"} />
      </div>
      <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
        {last ? <LastWord contact={order.contact} /> : t("orderContact.hint")}
      </p>
      <div
        role="group"
        aria-label={t("orderContact.title")}
        className="mt-2 grid grid-cols-3 gap-2"
      >
        {CONTACT_MARKS.map((mark) => {
          const Icon = ICONS[mark];
          return (
            <Button
              key={mark}
              type="button"
              size="sm"
              variant={last?.mark === mark ? "default" : "outline"}
              className="h-11 px-3 aria-pressed:disabled:opacity-100"
              aria-pressed={last?.mark === mark}
              // Said once is said; «لم يردّ» again is another call.
              disabled={pending !== null || (mark === "confirmed" && last?.mark === mark)}
              data-testid={`order-contact-press-${mark}`}
              onClick={() => void press(mark)}
            >
              <Icon className="ml-1 h-4 w-4" />
              {t(`orderContact.press.${mark}`)}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function LastWord({ contact: { marks } }: { contact: Contact }) {
  const last = marks[marks.length - 1];
  const count = lastInARow(marks);
  return (
    <span data-testid="order-contact-last">
      {count > 1 ? `${t("orderContact.times", { count: numberFormat.format(count) })} · ` : null}
      {formatDate(last.createdAt)}
    </span>
  );
}
