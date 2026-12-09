import { LOCALE } from "@/lib/locale";
/** «نقاطي»: what the points page reads, and the note on points still held for a return. */

export type Points = {
  balance: number;
  owed: number;
  yearPoints: number;
  spendable: number;
  pending: number;
  pendingReleaseAt: string | null;
  holdDays: number;
  tier: { code: string; label: string; multiplierPct: number };
  next: { code: string; label: string; minPoints: number; toNext: number } | null;
  tiers: { code: string; label: string; minPoints: number; multiplierPct: number }[];
  earnRule: { iqdPerPoint: number };
  history: {
    id: string;
    delta: number;
    label: string;
    orderId: string | null;
    createdAt: string;
  }[];
  nextCursor: string | null;
};

/** «قيد التأكيد»: points of orders still inside their return window, and when the first free up. */
export function PendingPointsNote({ points }: { points: Points }) {
  if (points.pending <= 0) return null;
  const first = points.pendingReleaseAt
    ? `، أوّلها في ${new Date(points.pendingReleaseAt).toLocaleDateString(LOCALE)}`
    : "";
  return (
    <p className="text-xs" data-testid="market-points-pending">
      منها {points.pending.toLocaleString(LOCALE)} نقطة قيد التأكيد — تصير متاحة بعد انتهاء مهلة
      الإرجاع ({points.holdDays.toLocaleString(LOCALE)} يوماً من التسليم){first}.
    </p>
  );
}
