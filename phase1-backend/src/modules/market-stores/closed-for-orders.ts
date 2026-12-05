import { Prisma } from "@prisma/client";

/**
 * What the market's store page says about ordering. A store on vacation or paused is browsable but
 * takes no orders, and one under maintenance takes none until its «until» passes: the checkout
 * refuses all three, so the page says it first. A maintenance window scheduled on the store is the
 * fourth (review 3): checkout reads it through `effectiveStoreState`, so the page reads it too.
 */
export function closedForOrdersNote(
  store: {
    vacationMode: boolean;
    vacationMessage: string | null;
    status: string;
    statusMessage: string | null;
    maintenanceUntil: Date | null;
  },
  now: Date,
  window: { messageAr: string } | null = null
): string | null {
  if (store.vacationMode || store.status === "paused")
    return (
      store.vacationMessage?.trim() ||
      store.statusMessage?.trim() ||
      "المتجر لا يستقبل طلبات حالياً."
    );
  if (window && store.status !== "maintenance") return window.messageAr;
  const maintenanceOver = store.maintenanceUntil !== null && store.maintenanceUntil <= now;
  if (store.status === "maintenance" && !maintenanceOver)
    return store.statusMessage?.trim() || "المتجر مغلق للصيانة.";
  return null;
}

/** SQL: the store (aliased `st`) is not suspended or closed by the platform or its owner. */
export const OPEN_STORE = Prisma.sql`st.status NOT IN ('suspended', 'closed')`;

/** SQL: a store (`st`, owner account `m_acc`) the market shows. */
export const LISTED_STORE = Prisma.sql`st.market_status = 'listed' AND st.is_active
  AND m_acc.is_active AND ${OPEN_STORE}`;

/** The store fields {@link closedForOrdersNote} reads. */
export const ORDERING_STATE_SELECT = {
  vacationMode: true,
  vacationMessage: true,
  status: true,
  statusMessage: true,
  maintenanceUntil: true,
} as const;
