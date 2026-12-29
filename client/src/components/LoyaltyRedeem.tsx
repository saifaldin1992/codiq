/**
 * CD-5 — redeeming points at checkout.
 *
 * The control is ABSENT when the programme is off or the balance is zero: an
 * empty points box on a checkout page is a question the shopper cannot answer
 * and a reminder that he has nothing.
 *
 * The balance is shown in MONEY beside the points, because «300 نقطة» is not a
 * quantity anyone can reason about until it is «3000 دينار». And the input is
 * capped at his balance, so the common mistake — asking to spend more than he
 * has — is prevented rather than refused after he presses.
 *
 * LOY-1 — THE MONEY IS EXACT, NOT AN ESTIMATE.
 *
 * A point now carries the value it was EARNED at, so there is no single rate to
 * multiply by: a shopper who earned before a rate cut holds points worth more
 * than the ones he earned after it, and both are his. `quote` below walks his
 * lots oldest-first — the same queue, in the same order, under the same cap the
 * server walks in `previewLoyaltyRedemption` — so the figure on this panel is
 * the discount the checkout will actually apply. A number here that the till
 * then contradicts is worse than no number at all.
 */
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { storefrontApi } from "@/lib/storefront-api";
import { LOCALE, numberFormat as money } from "@/lib/locale";
import { NumberField } from "@/components/ui/number-field";


type Lot = { points: number; pointValueIqd: number };

/**
 * The value of the first `points` points in the queue, bounded by what is left
 * to pay for goods. Mirrors the server walk exactly, STOP included: the queue
 * halts at a lot the order can no longer afford instead of skipping to a cheaper
 * one, so his oldest points are never stranded behind a single expensive one.
 */
function quote(
  lots: readonly Lot[],
  points: number,
  payableForGoodsIqd: number
): { points: number; discountIqd: number } {
  let payableLeft = Math.max(0, payableForGoodsIqd);
  let taken = 0;
  let discountIqd = 0;
  for (const lot of lots) {
    if (taken >= points) break;
    const affordable = Math.floor(payableLeft / lot.pointValueIqd);
    if (affordable <= 0) break;
    const take = Math.min(lot.points, points - taken, affordable);
    taken += take;
    discountIqd += take * lot.pointValueIqd;
    payableLeft -= take * lot.pointValueIqd;
  }
  return { points: taken, discountIqd };
}

export function LoyaltyRedeem({
  slug,
  payableForGoodsIqd,
  onChange,
  onDiscount,
}: {
  slug: string;
  payableForGoodsIqd: number;
  onChange: (points: number) => void;
  onDiscount: (discountIqd: number) => void;
}) {
  // `balance` here is what he may SPEND now; points from orders still inside their return window
  // are shown beside it and are not offered (LOY-2).
  const [state, setState] = useState<{
    balance: number;
    balanceValueIqd: number;
    lots: Lot[];
    pending: number;
    pendingReleaseAt: string | null;
  } | null>(null);
  const [points, setPoints] = useState(0);

  useEffect(() => {
    let alive = true;
    void storefrontApi
      .loyalty(slug)
      .then((data) => {
        // Points still inside a return window are his but not yet spendable: with none
        // spendable there is nothing to offer, only the note of what is coming.
        if (!alive || !data.enabled || data.balance <= 0) return;
        const lots = data.spendableLots ?? data.lots;
        setState({
          balance: data.spendable ?? data.balance,
          balanceValueIqd: lots.reduce((sum, lot) => sum + lot.points * lot.pointValueIqd, 0),
          lots,
          pending: data.pending ?? 0,
          pendingReleaseAt: data.pendingReleaseAt ?? null,
        });
      })
      // A points panel that fails to load must never block a checkout.
      .catch(() => {
        /* stays hidden */
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  // The cap moves as the cart and the coupon move, so the quote is recomputed
  // from the same inputs the server will see rather than remembered from the
  // moment he typed.
  const applied = state
    ? quote(state.lots, points, payableForGoodsIqd)
    : { points: 0, discountIqd: 0 };
  useEffect(() => {
    onDiscount(applied.discountIqd);
  }, [applied.discountIqd, onDiscount]);

  if (!state) return null;

  function apply(next: number) {
    const bounded = Math.max(0, Math.min(Math.floor(next) || 0, state!.balance));
    setPoints(bounded);
    onChange(bounded);
  }

  const spendable = state.balance > 0;
  return (
    <section
      className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-3.5"
      data-testid="loyalty-redeem"
    >
      <p className="flex items-center gap-2 text-sm font-bold text-[var(--storefront-text)]">
        <Sparkles className="h-4 w-4 text-[var(--storefront-accent)]" aria-hidden="true" /> نقاطك
      </p>
      {spendable ? (
        <p className="mt-0.5 text-[13px] text-[var(--storefront-muted)]">
          لديك <b className="font-bold">{money.format(state.balance)}</b> نقطة، تساوي{" "}
          <b className="font-bold">{money.format(state.balanceValueIqd)}</b> دينار.
        </p>
      ) : null}
      {state.pending > 0 ? (
        <p
          className="mt-0.5 text-[12px] text-[var(--storefront-muted)]"
          data-testid="loyalty-pending"
        >
          {spendable ? "و" : "لديك "}
          {money.format(state.pending)} نقطة قيد التأكيد حتى تنتهي مهلة إرجاع طلباتها
          {state.pendingReleaseAt
            ? ` — تُتاح ابتداءً من ${new Date(state.pendingReleaseAt).toLocaleDateString(LOCALE)}`
            : ""}
          .
        </p>
      ) : null}
      {spendable ? (
        <>
          <label className="mt-2 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[var(--storefront-text)]">
            <span>اصرف</span>
            <NumberField as="input"
              min={0}
              max={state.balance}
              step={1}
              value={points}
              onChange={(event) => apply(Number(event.target.value))}
              className="w-28 rounded-xl border border-[var(--storefront-border)] bg-codiq-surface px-3 py-1.5 text-sm tabular-nums outline-none focus:border-[var(--storefront-accent)]"
              aria-label={`النقاط المصروفة، بحد أقصى ${state.balance}`}
            />
            <span>نقطة</span>
            <button
              type="button"
              onClick={() => apply(state.balance)}
              className="rounded-xl px-2 py-1 text-[12px] font-bold text-[var(--storefront-accent)] hover:underline"
            >
              اصرفها كلها
            </button>
          </label>
        </>
      ) : null}
      {applied.discountIqd > 0 ? (
        <p className="mt-1.5 text-[13px] font-bold text-codiq-success">
          خصم {money.format(applied.discountIqd)} دينار على قيمة المنتجات
          {/* Said plainly, because it is the question every shopper asks next. */}
          <span className="font-normal text-[var(--storefront-muted)]">
            {" "}
            — أجور التوصيل تُدفع نقداً كالمعتاد
          </span>
        </p>
      ) : null}
      {points > applied.points ? (
        // He asked for more than this order can absorb. Said out loud, because
        // the alternative is a number that quietly disagrees with the total.
        <p className="mt-1.5 text-[13px] text-[var(--storefront-muted)]">
          هذا الطلب يستوعب {money.format(applied.points)} نقطة فقط، والباقي يبقى في رصيدك.
        </p>
      ) : null}
    </section>
  );
}
