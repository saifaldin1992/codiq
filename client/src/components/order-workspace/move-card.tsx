/** The order's next step: who carries it, a note with the move, and the moves it may make. */
import { useEffect, useState } from "react";
import { CheckCircle2, Clock3 } from "lucide-react";
import { t } from "@/i18n";
import { InspectionLink } from "@/components/returns/InspectionLink";
import { TextAreaField } from "@/components/ui/field";
import { useCourierSuggestions } from "./courier-suggestions";
import { DeliveryFields } from "./delivery-fields";
import { MoveButtons } from "./move-buttons";
import { api, basePath, Notice, transitions } from "./shared";
import type { Order, OrderStatus, Scope } from "./shared";

type Props = {
  order: Order;
  scope: Extract<Scope, { kind: "merchant" }>;
  /** Runs one write on the order; the page shows what came of it. */
  write: (send: () => Promise<{ order: Order }>) => Promise<boolean>;
};

const json = (method: string, body: object) => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/** ق-246: the handover facts, typed beside «قيد التوصيل» — when the courier is known. */
function useDelivery({ order, scope, write }: Props) {
  const [courierName, setCourierName] = useState(order.courierName ?? "");
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [pendingDelivery, setPending] = useState(false);
  const courierSuggestions = useCourierSuggestions(scope, order, setCourierName); // ج-10, ع-5
  useEffect(() => {
    setCourierName(order.courierName ?? "");
    setTrackingNumber(order.trackingNumber ?? "");
  }, [order.id, order.courierName, order.trackingNumber]);
  const typed = { courierName: courierName.trim(), trackingNumber: trackingNumber.trim() };
  /** A later correction (the courier's name, a late waybill); refused before the handover. */
  async function onSave() {
    setPending(true);
    const body = {
      courierName: typed.courierName || null,
      trackingNumber: typed.trackingNumber || null,
      expectedVersion: order.version,
    };
    await write(() => api(`${basePath(scope)}/${order.id}/delivery`, json("PATCH", body)));
    setPending(false);
  }
  const fields = { courierName, setCourierName, trackingNumber, setTrackingNumber };
  return { typed, fields: { ...fields, courierSuggestions, order, pendingDelivery, onSave } };
}

/** The server refuses new→processing until the prescription is approved; the page says why. */
function waitsFor({ status, prescriptionStatus: rx }: Order) {
  if (status !== "new" || !rx || rx === "approved") return null;
  return t(`orderPage.rx.wait.${rx}`);
}

type Handover = ReturnType<typeof useDelivery>["typed"];

/** One press moves the order, with the note typed beside it. */
function useMove({ order, scope, write }: Props, typed: Handover) {
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<OrderStatus | null>(null);
  async function move(toStatus: OrderStatus, returnReason?: string) {
    setPending(toStatus);
    const handover = toStatus === "out_for_delivery";
    const body = {
      toStatus,
      expectedVersion: order.version,
      note: note.trim() || undefined,
      returnReason,
      // ق-246: only the handover edge carries the courier; every other click sends nothing.
      courierName: (handover && typed.courierName) || undefined,
      trackingNumber: (handover && typed.trackingNumber) || undefined,
    };
    const done = await write(() =>
      api(`${basePath(scope)}/${order.id}/status`, json("POST", body))
    );
    if (done) setNote("");
    setPending(null);
  }
  return { note, setNote, pending, move };
}

export function MoveCard(props: Props) {
  const { order, scope } = props;
  const { typed, fields } = useDelivery(props);
  const { note, setNote, pending, move } = useMove(props, typed);
  const targets = transitions[order.status];
  const waits = waitsFor(order);
  const stopped = order.status === "cancelled" || order.status === "rejected";
  const onItsWay = targets.includes("out_for_delivery") || (order.handedOverAt && !stopped);
  const carried = onItsWay && order.fulfilment !== "pickup";
  return (
    <div className="mt-3 rounded-[20px] border border-codiq-border bg-codiq-surface-sunken p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <Clock3 className="h-4 w-4 text-codiq-accent" />
        <h3 className="text-sm font-bold text-codiq-text-secondary">{t("orderPage.move")}</h3>
      </div>
      {targets.length ? (
        <>
          {carried ? <DeliveryFields {...fields} onSave={() => void fields.onSave()} /> : null}
          <MoveButtons
            {...{ order, targets, pending }}
            blockedWords={waits && t("orderPage.rx.blocked")}
            onMove={(to, reason) => void move(to, reason)}
          />
          {waits ? (
            <p
              data-testid="prescription-gate-reason"
              className="mt-3 rounded-xl bg-codiq-warning-soft px-3 py-2 text-xs leading-6 text-codiq-warning"
            >
              {waits} {t("orderPage.rx.stopStill")}
            </p>
          ) : null}
          <MoveNote note={note} setNote={setNote} />
        </>
      ) : (
        <Notice kind="info">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {t("orderPage.final")}
          </div>
          {order.status === "returned" && order.source !== "pos" && !scope.dashboardBase ? (
            <div className="mt-2">
              <InspectionLink storeSlug={scope.storeSlug} label={t("orderPage.inspect")} />
            </div>
          ) : null}
        </Notice>
      )}
    </div>
  );
}

/** Folded until he wants it: most moves carry no note. */
function MoveNote({ note, setNote }: { note: string; setNote: (note: string) => void }) {
  return (
    <details className="mt-3" open={note !== "" || undefined}>
      <summary className="cursor-pointer text-xs font-bold text-codiq-text-secondary">
        {t("orderPage.note")}
      </summary>
      <TextAreaField
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={1000}
        rows={2}
        aria-label={t("orderPage.note")}
        placeholder={t("orderPage.note.hint")}
        className="mt-2"
      />
    </details>
  );
}
