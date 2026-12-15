/**
 * One courier's line in the cash statement (ق-246) — and, since ج-10, his phone from the store's
 * own list under the name, a tap away. A courier typed by hand at handover has none.
 */
export type CourierRow = {
  courierName: string;
  /** ج-10: from the store's couriers, matched by name; null when he is not on the list. */
  phone: string | null;
  handedOver: number;
  delivered: number;
  returned: number;
  inTransit: number;
  collectedIqd: number;
  receivedIqd: number;
  outstandingIqd: number;
};

export function CourierName({ row }: { row: CourierRow }) {
  return (
    <>
      {row.courierName}
      {row.phone ? (
        <a
          href={`tel:${row.phone}`}
          dir="ltr"
          data-testid="courier-phone"
          className="block text-xs font-normal text-codiq-accent hover:underline"
        >
          {row.phone}
        </a>
      ) : null}
    </>
  );
}
