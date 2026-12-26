/** ق-522 — the paper of a return: what came back, and the money given. */
import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import { Paper, type PaperLook, Row, Rule } from "./Paper";
import { type Slip, SlipHead, SlipLines } from "./SaleSlip";

type BackSlip = Pick<Slip, "number" | "at" | "cashier" | "device" | "lines"> & {
  refundIqd: number;
};

export function ReturnSlip({ slip, look }: { slip: BackSlip; look: PaperLook }) {
  const worth = slip.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceIqd, 0);
  const share = worth - slip.refundIqd;
  return (
    <Paper look={look} title={t("paper.return")} number={slip.number}>
      <SlipHead {...slip} />
      <SlipLines lines={slip.lines} />
      <Rule />
      {share > 0 && <Row label={t("paper.share")} value={`− ${num(share)}`} />}
      <Row label={t("paper.refunded")} value={iqd(slip.refundIqd)} strong />
      <Rule />
      <p className="text-center">{t("paper.fromSale")}</p>
    </Paper>
  );
}
