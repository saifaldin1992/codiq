/** ق-523 — the day's report on paper. */
import { t } from "@/i18n";
import { dayTime } from "@/lib/locale";
import { type DayClose, differenceText, GoodsRows, MoneyRows } from "./DaySheet";
import { Paper, type PaperLook, Row, Rule } from "./Paper";

type Props = { day: DayClose; look: PaperLook; cashier: string; device: string };

export function DaySlip({ day, look, cashier, device }: Props) {
  return (
    <Paper look={look} title={t("day.paper")}>
      <Row label={t("day.from")} value={dayTime(day.openedAt)} />
      <Row label={t("day.to")} value={dayTime(day.closedAt)} />
      <Row
        label={t("paper.cashier")}
        value={[cashier, device].filter(Boolean).join(t("paper.and"))}
      />
      <Rule />
      <MoneyRows day={day} />
      <Rule />
      <p className="text-center text-[1.25em] font-bold">{differenceText(day) ?? t("day.even")}</p>
      {day.reason && <p>{t("day.whySaid", { reason: day.reason })}</p>}
      <Rule />
      <GoodsRows day={day} />
    </Paper>
  );
}
