/**
 * The cards the assistant sends — an order, a ticket, help answers, buttons. The buyer's side links
 * to his order (the market's page or the storefront's); the store's side shows the facts unlinked.
 */
import { Link } from "wouter";
import type { MessageCard, OrderCard, ThreadSide, TicketCard } from "./types";

const box =
  "space-y-1.5 rounded-2xl border border-[var(--codiq-border)] bg-[var(--codiq-surface)] p-3";
const linkClass = "inline-block text-xs font-bold text-[var(--codiq-accent)] underline";

function OrderBox({ card, side }: { card: OrderCard; side: ThreadSide }) {
  const linked = side !== "store";
  // The market's router is rooted at /market; the storefront's link is the server's, absolute.
  const href = side === "shopper" ? `/orders/${card.orderId}` : card.link;
  return (
    <div className={box} data-testid="message-card-order">
      <p className="text-sm font-black text-[var(--codiq-text)]">طلب {card.orderNumber}</p>
      <p className="text-xs text-[var(--codiq-text-secondary)]">
        {card.statusLabel}
        {card.deliveryStage ? ` · ${card.deliveryStage}` : ""} ·{" "}
        {card.totalIqd.toLocaleString("ar-IQ")} د.ع
      </p>
      {linked && card.handoverCode ? (
        <p className="text-xs text-[var(--codiq-text)]">
          رمز الاستلام: <b dir="ltr">{card.handoverCode}</b>
        </p>
      ) : null}
      {linked ? (
        <Link href={href} className={linkClass}>
          {card.canCancel ? "افتح الطلب للإلغاء" : "تتبّع الطلب"}
        </Link>
      ) : null}
    </div>
  );
}

function TicketBox({ card, linked }: { card: TicketCard; linked: boolean }) {
  const href = card.ticketId
    ? `/tickets/${card.ticketId}`
    : card.allowed
      ? `/tickets/new?order=${encodeURIComponent(card.orderId)}`
      : null;
  return (
    <div className={box} data-testid="message-card-ticket">
      <p className="text-sm font-black text-[var(--codiq-text)]">الطلب {card.orderNumber}</p>
      {card.reason ? (
        <p className="text-xs text-[var(--codiq-text-secondary)]">{card.reason}</p>
      ) : null}
      {linked && href ? (
        <Link href={href} className={linkClass}>
          {card.ticketId ? "افتح التذكرة" : "افتح تذكرة دعم"}
        </Link>
      ) : null}
    </div>
  );
}

export function MessageCardView({
  card,
  side,
  onAction,
}: {
  card: MessageCard;
  side: ThreadSide;
  /** Present only while the assistant answers, and only for the buyer. */
  onAction?: (action: string) => void;
}) {
  if (card.type === "order") return <OrderBox card={card} side={side} />;
  if (card.type === "ticket") return <TicketBox card={card} linked={side === "shopper"} />;
  // The rating card's form is drawn under the thread while the round is still unrated.
  if (card.type === "rating") return null;
  if (card.type === "articles")
    return (
      <div className={box} data-testid="message-card-articles">
        {card.items.map((item) => (
          <details key={item.id} className="text-xs">
            <summary className="cursor-pointer font-bold text-[var(--codiq-text)]">
              {item.question}
            </summary>
            <p className="mt-1 whitespace-pre-line text-[var(--codiq-text-secondary)]">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    );
  if (!onAction) return null;
  return (
    <div className="flex flex-wrap gap-2" data-testid="message-quick-replies">
      {card.options.map((option) => (
        <button
          key={option.action}
          type="button"
          onClick={() => onAction(option.action)}
          className="rounded-full border border-[var(--codiq-accent)] px-3 py-1.5 text-xs font-bold text-[var(--codiq-accent)]"
          data-testid={`message-action-${option.action}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
