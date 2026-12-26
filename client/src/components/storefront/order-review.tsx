/**
 * ق-505 — «راجع طلبك»: the last look before an order is sent, from the checkout and from the
 * product page's own form alike. Nothing is sent until he confirms here; «تعديل» or closing it
 * takes him back to what he typed.
 */
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";

export type Reviewed = {
  lines: { key: string; name: string; quantity: number; totalIqd: number }[];
  /** The name and the phone, then the address when something is delivered. */
  who: string[];
  address: string[];
  /** ق-525: he collects it — what to say in the address’s place. */
  pickup?: string[];
  payment: string;
  discountIqd: number;
  /** Null when nothing is delivered. */
  feeIqd: number | null;
  totalIqd: number;
};

type Props = {
  order: Reviewed;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

const box = "rounded-2xl bg-codiq-surface-sunken p-4 text-sm";
const muted = "text-xs font-bold text-codiq-text-muted";

export function OrderReview({ order, busy, onConfirm, onClose }: Props) {
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent data-testid="order-review" showCloseButton={false}>
        <DialogHeader className="text-right sm:text-right">
          <DialogTitle className="leading-7">{t("review.title")}</DialogTitle>
          <DialogDescription className="leading-6">{t("review.lead")}</DialogDescription>
        </DialogHeader>
        <Lines order={order} />
        <Recipient order={order} busy={busy} onEdit={onClose} />
        <Sums order={order} />
        <Button
          type="button"
          data-testid="order-review-confirm"
          disabled={busy}
          onClick={onConfirm}
          className="h-12 w-full font-black"
        >
          {busy ? t("review.sending") : t("review.confirm")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Lines({ order }: { order: Reviewed }) {
  return (
    <section className={box}>
      <h3 className={muted}>{t("review.items")}</h3>
      <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto">
        {order.lines.map((line) => (
          <li key={line.key} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">
              {line.name} × {line.quantity}
            </span>
            <span className="shrink-0 font-bold tabular-nums">{iqd(line.totalIqd)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type RecipientProps = { order: Reviewed; busy: boolean; onEdit: () => void };

function Recipient({ order, busy, onEdit }: RecipientProps) {
  return (
    <section className={box} data-testid="order-review-to">
      <div className="flex items-center justify-between gap-3">
        <h3 className={muted}>{t(order.address.length ? "review.to" : "review.toDigital")}</h3>
        <Button
          type="button"
          variant="text"
          size="sm"
          data-testid="order-review-edit"
          disabled={busy}
          onClick={onEdit}
        >
          {t("review.edit")}
        </Button>
      </div>
      <p className="mt-1 font-bold text-codiq-text">
        {order.who.filter(Boolean).map((part) => (
          <bdi key={part} className="me-2">
            {part}
          </bdi>
        ))}
      </p>
      <p className="mt-1 leading-6 text-codiq-text-secondary">
        {(order.pickup ?? order.address).filter(Boolean).join(t("review.comma"))}
      </p>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-codiq-text-secondary">{label}</dt>
      <dd className="font-bold tabular-nums text-codiq-text">{children}</dd>
    </div>
  );
}

function Sums({ order }: { order: Reviewed }) {
  const { discountIqd, feeIqd, payment, totalIqd } = order;
  return (
    <dl className={`${box} space-y-2`}>
      <Row label={t("review.payment")}>{payment}</Row>
      {discountIqd > 0 ? <Row label={t("review.off")}>-{iqd(discountIqd)}</Row> : null}
      {feeIqd === null ? null : (
        <Row label={t("review.delivery")}>{feeIqd === 0 ? t("review.free") : iqd(feeIqd)}</Row>
      )}
      <div className="flex justify-between gap-3 border-t border-codiq-border pt-2 font-black">
        <dt>{t("review.total")}</dt>
        <dd className="tabular-nums" data-testid="order-review-total">
          {iqd(totalIqd)}
        </dd>
      </div>
    </dl>
  );
}
