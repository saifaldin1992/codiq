/** One customer on «خصوصية الزبائن» (ق-505): who he is, and what may be done about his data. */
import type { ReactNode } from "react";
import { arCustomerPrivacy as words } from "@/i18n/ar-customer-privacy";
import { displayPhone } from "@/lib/contact-links";
import { num } from "@/lib/locale";

type Shown = { fullName: string; phone: string | null; ordersCount: number };

export function CustomerLine(props: { customer: Shown; note?: string; children: ReactNode }) {
  const { fullName, phone, ordersCount } = props.customer;
  return (
    <div
      data-testid="privacy-customer"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-codiq-border pt-3"
    >
      <div className="min-w-0 text-sm">
        <p className="font-bold text-codiq-text">
          <bdi>{fullName}</bdi> {phone ? <bdi dir="ltr">{displayPhone(phone)}</bdi> : null}
        </p>
        <p className="mt-0.5 text-xs text-codiq-text-muted">
          {[props.note, words.orders.replace("{n}", num(ordersCount))].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="flex gap-2">{props.children}</div>
    </div>
  );
}
