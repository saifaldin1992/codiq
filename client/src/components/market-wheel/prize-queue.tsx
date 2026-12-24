/**
 * The physical prizes shoppers won and claimed, to be sent — of every wheel (ق-498): a new wheel
 * does not put away what an older one still owes.
 */
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askText } from "@/components/ui/confirm-dialog";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { t } from "@/i18n";
import { dashboardApi as call } from "@/lib/dashboard-api";
import { usePaged } from "@/messaging/usePaged";

type Win = {
  id: string;
  prize: { label: string };
  shopper: { name: string | null; phone: string | null };
  address: {
    recipientName: string;
    phoneNormalized: string;
    addressLine: string;
    district: { nameAr: string };
  } | null;
};

const whereTo = ({ address, shopper }: Win) =>
  address
    ? [address.recipientName, address.district.nameAr, address.addressLine].join(
        t("survey.separator")
      )
    : (shopper.name ?? "");

export function PrizeQueue(props: {
  busy: boolean;
  run: (action: () => Promise<unknown>, done: string) => Promise<unknown>;
}) {
  const list = usePaged<Win>("/api/platform/market/wheel-wins?status=shipping", "wins");
  const settle = (win: Win, body: { status: string; note?: string }, done: string) =>
    void props
      .run(
        () =>
          call(`/api/platform/market/wheel-wins/${win.id}/status`, {
            method: "POST",
            body: JSON.stringify(body),
          }),
        done
      )
      .then(() => list.reload());
  const cancel = async (win: Win) => {
    const note = await askText(t("wheelQueue.why"));
    if (note) settle(win, { status: "cancelled", note }, t("wheelQueue.saidCancelled"));
  };
  return (
    <Card as="section" className="space-y-3" data-testid="wheel-queue">
      <h3 className="font-bold text-codiq-text">{t("wheelQueue.title")}</h3>
      {list.failure ? <NotRead why={list.failure} onRetry={() => void list.reload()} /> : null}
      {!list.rows && !list.failure ? <LoadingLine /> : null}
      {list.rows?.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("wheelQueue.none")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {list.rows?.map((win) => (
          <li
            key={win.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
            data-testid="wheel-win"
          >
            <span>
              {win.prize.label} — {whereTo(win)}{" "}
              <span dir="ltr">{win.address?.phoneNormalized ?? win.shopper.phone}</span>
            </span>
            <span className="flex gap-2">
              <Button
                size="sm"
                disabled={props.busy}
                onClick={() => settle(win, { status: "delivered" }, t("wheelQueue.saidDelivered"))}
              >
                {t("wheelQueue.delivered")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={props.busy}
                onClick={() => void cancel(win)}
              >
                {t("wheelQueue.cancel")}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <LoadMoreButton cursor={list.nextCursor} busy={list.busy} onLoad={() => void list.more()} />
    </Card>
  );
}
