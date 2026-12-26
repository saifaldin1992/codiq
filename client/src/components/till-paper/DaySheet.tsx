/** ق-523 — one closed day: the drawer, then the goods. The till and the merchant read the same. */
import { Badge } from "@/components/ui/badge";
import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import { Row } from "./Paper";

export type DaySums = {
  openedAt: string;
  openingIqd: number;
  salesCount: number;
  salesIqd: number;
  returnsCount: number;
  refundsIqd: number;
  piecesSold: number;
  piecesShort: number;
  piecesBack: number;
};
export type Day = DaySums & { takenIqd: number; expectedIqd: number; countedIqd: number };
export type DayClose = Day & { id: string; closedAt: string; reason: string | null };

export const expectedOf = (day: DaySums, takenIqd: number) =>
  day.openingIqd + day.salesIqd - day.refundsIqd - takenIqd;

/** «ناقص ١٬٠٠٠», «زائد ٥٠٠», or null when the drawer holds what it should. */
export function differenceText({ countedIqd, expectedIqd }: Day) {
  const difference = countedIqd - expectedIqd;
  if (!difference) return null;
  return t(difference < 0 ? "day.short" : "day.over", { amount: iqd(Math.abs(difference)) });
}

export function DifferenceBadge({ day }: { day: Day }) {
  const difference = differenceText(day);
  return <Badge tone={difference ? "warning" : "success"}>{difference ?? t("day.evenTag")}</Badge>;
}

export function MoneyRows({ day }: { day: Day }) {
  const sales = t("day.sales", { count: num(day.salesCount) });
  const refunds = t("day.refunds", { count: num(day.returnsCount) });
  return (
    <>
      <Row label={t("day.opening")} value={iqd(day.openingIqd)} />
      <Row label={sales} value={`+ ${iqd(day.salesIqd)}`} />
      <Row label={refunds} value={`− ${iqd(day.refundsIqd)}`} />
      <Row label={t("day.takenOut")} value={`− ${iqd(day.takenIqd)}`} />
      <Row label={<b>{t("day.expected")}</b>} value={<b>{iqd(day.expectedIqd)}</b>} />
      <Row label={t("day.counted")} value={iqd(day.countedIqd)} />
    </>
  );
}

export function GoodsRows({ day }: { day: DaySums }) {
  const { piecesSold, piecesShort, piecesBack } = day;
  return (
    <>
      <Row label={t("day.piecesSold")} value={num(piecesSold)} />
      {piecesShort > 0 && <Row label={t("day.piecesShort")} value={num(piecesShort)} />}
      <Row label={t("day.piecesBack")} value={num(piecesBack)} />
      <Row label={t("day.piecesOut")} value={num(piecesSold - piecesShort - piecesBack)} />
    </>
  );
}

const WELL = "space-y-2.5 rounded-xl bg-codiq-surface-sunken p-4 text-sm";

export function DaySheet({ day, goods }: { day: Day; goods?: boolean }) {
  return (
    <div className="space-y-3">
      <div className={WELL} data-testid="day-money">
        <MoneyRows day={day} />
      </div>
      {goods && (
        <div className={WELL} data-testid="day-goods">
          <p className="font-bold">{t("day.goods")}</p>
          <GoodsRows day={day} />
        </div>
      )}
    </div>
  );
}
