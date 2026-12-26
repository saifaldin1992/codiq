/** ق-521 — the receipt of a sale. */
import { t } from "@/i18n";
import { dayTime, iqd, num } from "@/lib/locale";
import { Paper, type PaperLook, Row, Rule } from "./Paper";

type SlipLine = { name: string; quantity: number; unitPriceIqd: number };
export type Slip = {
  number: string;
  at: number;
  cashier: string;
  device: string;
  lines: SlipLine[];
  discountIqd: number;
  totalIqd: number;
  receivedIqd: number;
};

/** Who and when, on every paper of the till. */
export function SlipHead({ at, cashier, device }: Pick<Slip, "at" | "cashier" | "device">) {
  const who = [cashier, device].filter(Boolean).join(t("paper.and"));
  return (
    <>
      <Row label={t("paper.date")} value={dayTime(at)} />
      {who && <Row label={t("paper.cashier")} value={who} />}
      <Rule />
    </>
  );
}

export function SlipLines({ lines }: { lines: SlipLine[] }) {
  return lines.map((line, index) => (
    <div key={index} className="mb-1">
      <p>{line.name}</p>
      <Row
        label={`${num(line.quantity)} × ${num(line.unitPriceIqd)}`}
        value={num(line.quantity * line.unitPriceIqd)}
      />
    </div>
  ));
}

export function SaleSlip({ slip, look }: { slip: Slip; look: PaperLook }) {
  const { totalIqd, discountIqd, receivedIqd } = slip;
  return (
    <Paper look={look} number={slip.number}>
      <SlipHead {...slip} />
      <SlipLines lines={slip.lines} />
      <Rule />
      {discountIqd > 0 && (
        <>
          <Row label={t("paper.subtotal")} value={num(totalIqd + discountIqd)} />
          <Row label={t("paper.discount")} value={`− ${num(discountIqd)}`} />
        </>
      )}
      <Row label={t("paper.total")} value={iqd(totalIqd)} strong />
      {receivedIqd >= totalIqd && (
        <>
          <Row label={t("paper.received")} value={num(receivedIqd)} />
          <Row label={t("paper.change")} value={num(receivedIqd - totalIqd)} />
        </>
      )}
      <Rule />
      <div className="text-center">
        {look.receipt.foot && <p>{look.receipt.foot}</p>}
        <p>{t("paper.thanks")}</p>
      </div>
    </Paper>
  );
}
