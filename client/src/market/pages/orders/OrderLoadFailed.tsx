import { Link } from "wouter";
import { Package } from "lucide-react";
import { MarketEmptyState } from "../../MarketEmptyState";

const PILL =
  "rounded-full bg-[var(--codiq-accent)] px-5 py-2.5 text-sm font-bold text-[var(--codiq-surface)]";

/**
 * «Not found» only when the server said 404. A timeout on a weak connection used to say the
 * order did not exist — and a shopper told that may well order again.
 */
export function OrderLoadFailed(props: { text: string; missing: boolean; retry: () => void }) {
  return (
    <MarketEmptyState
      icon={Package}
      title={props.missing ? "الطلب غير موجود" : "تعذّر تحميل الطلب"}
      body={props.text}
      action={
        props.missing ? (
          <Link href="/orders" className={PILL}>
            طلباتي
          </Link>
        ) : (
          <button type="button" onClick={props.retry} className={PILL}>
            أعد المحاولة
          </button>
        )
      }
    />
  );
}
