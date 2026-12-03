/** After-commit announcement of an order transition (the state machine and its callers). */
import { domainEvents } from "../events/domain-events.js";
import type { OrderTransitionActor } from "./order-lifecycle.service.js";

/** After commit: extension modules react without the state machine knowing them. */
export function announceOrderTransition(
  storeId: string,
  actor: Pick<OrderTransitionActor, "kind">,
  order: { id: string; orderNumber: string; status: string },
  fromStatus: string
) {
  domainEvents.emit("order.status_changed", {
    storeId,
    orderId: order.id,
    orderNumber: order.orderNumber,
    from: fromStatus,
    to: order.status,
    actorKind: actor.kind,
  });
}
