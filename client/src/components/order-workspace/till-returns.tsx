/** ق-522 — on a counter sale's own page: what the customer brought back, when, and to whom. */
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { arOrderReturns } from "@/i18n/ar-order-returns";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { lineName } from "@/lib/line-name";
import { dayTime, iqd, num } from "@/lib/locale";

type Piece = { name: string; variantName: string | null; quantity: number; damaged: boolean };
type Entry = {
  id: string;
  at: string;
  reason: string;
  refundIqd: number;
  device: string | null;
  by: string;
  lines: Piece[];
};
const reasons: Record<string, string> = arOrderReturns.reasons;

/** `status` moves when the rest comes back from this very page. */
export function TillReturnsCard(props: { storeSlug: string; orderId: string; status: string }) {
  const { storeSlug, orderId, status } = props;
  const [returns, setReturns] = useState<Entry[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/orders/${orderId}`;
    dashboardApi<{ returns: Entry[] }>(`${url}/till-returns`).then(
      (reply) => setReturns(reply.returns),
      (error: unknown) => setFailure(failureText(error))
    );
  }, [storeSlug, orderId, status]);
  if (!returns.length) return <Notice tone="danger">{failure}</Notice>;
  return (
    <Card as="section" look="lg soft" data-testid="till-returns">
      <h3 className="text-base font-bold text-codiq-text">{t("orderPage.tillReturns")}</h3>
      <ul className="mt-3 divide-y divide-codiq-border">
        {returns.map((entry) => (
          <li key={entry.id} className="py-3 text-sm">
            <div className="flex justify-between gap-3 font-bold">
              <span>{reasons[entry.reason] ?? reasons.other}</span>
              <span className="tabular-nums">{iqd(entry.refundIqd)}</span>
            </div>
            <p className="mt-1 text-xs text-codiq-text-muted">
              {[dayTime(entry.at), entry.by, entry.device].filter(Boolean).join(" · ")}
            </p>
            {entry.lines.map((piece, index) => (
              <p key={index} className="mt-1 text-codiq-text-secondary">
                {num(piece.quantity)} × {lineName(piece.name, piece.variantName)}
                {piece.damaged && ` (${t("orderPage.tillReturns.damaged")})`}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </Card>
  );
}
