import { t } from "@/i18n";
import { LOCALE, numberFormat } from "@/lib/locale";
import type { MarketProductDetail } from "@/market/market-products";

const day = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString(LOCALE, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/**
 * The pre-order note on the market product page: book before the shipment, the two dates when
 * the store gave them, and ideas study س-5's counter when the store capped the booking.
 */
export function PreorderNote({
  preorder,
}: {
  preorder: NonNullable<MarketProductDetail["preorder"]>;
}) {
  const room = preorder.room;
  return (
    <div
      className="rounded-2xl bg-codiq-accent-soft px-3 py-2 text-xs leading-6 text-codiq-accent-on-soft"
      data-testid="market-product-preorder"
    >
      {t("preorder.note")}
      {preorder.releaseOn ? t("preorder.noteRelease", { date: day(preorder.releaseOn) }) : ""}
      {preorder.shipsBy ? t("preorder.noteShips", { date: day(preorder.shipsBy) }) : ""}
      {room ? (
        <span className="mt-1 block font-bold" data-testid="market-product-preorder-room">
          {room.left === 0
            ? t("preorder.full")
            : t("preorder.room", {
                booked: numberFormat.format(room.booked),
                left: numberFormat.format(room.left),
              })}
        </span>
      ) : null}
    </div>
  );
}
