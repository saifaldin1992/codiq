/** ق-522 — find the receipt, pick what came back, hand over the money. */
import { ReturnSlip } from "@/components/till-paper/ReturnSlip";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import { FindSale } from "./FindSale";
import { PickPieces } from "./PickPieces";
import { countOf, labelOf, type Made, picked } from "./shared";
import type { Desk } from "./use-desk";
import { type ReturnView, useReturn } from "./use-return";

export function ReturnScreen({ desk }: { desk: Desk }) {
  const view = useReturn(desk);
  const { sale, made } = view;
  return (
    <div className="mx-auto max-w-[620px]">
      <Card>
        {made ? (
          <ReturnDone desk={desk} made={made} view={view} />
        ) : sale ? (
          <PickPieces sale={sale} view={view} />
        ) : (
          <FindSale finder={view.finder} />
        )}
      </Card>
    </div>
  );
}

function slipOf({ sale, picks, refundIqd, at }: Made, desk: Desk) {
  const lines = sale.lines
    .map((line) => ({ line, quantity: picked(picks, line).quantity }))
    .filter((entry) => entry.quantity > 0)
    .map(({ line, quantity }) => {
      return { name: labelOf(line), quantity, unitPriceIqd: line.unitPriceIqd };
    });
  const by = { cashier: desk.printer.cashier, device: desk.device?.label ?? "" };
  return { number: sale.number, at: Date.parse(at), ...by, lines, refundIqd };
}

function ReturnDone({ desk, made, view }: { desk: Desk; made: Made; view: ReturnView }) {
  const { printer } = desk;
  const facts = [
    ["back.toShelf", countOf(made.sale, made.picks, false)],
    ["back.toDamaged", countOf(made.sale, made.picks, true)],
  ] as const;
  const print = () => printer.print(<ReturnSlip slip={slipOf(made, desk)} look={printer.look} />);
  return (
    <div data-testid="return-done">
      <h2 className="text-center text-lg font-bold">{t("back.done")}</h2>
      <p className="mt-4 text-center text-sm text-codiq-text-muted">{t("back.hand")}</p>
      <p
        data-testid="return-given"
        className="text-center font-display text-4xl font-extrabold tabular-nums"
      >
        {iqd(made.refundIqd)}
      </p>
      <dl className="my-5 divide-y divide-codiq-border text-sm">
        {facts.map(
          ([word, count]) =>
            count > 0 && (
              <Fact key={word} word={t(word)}>
                {num(count)}
              </Fact>
            )
        )}
        <Fact word={t("back.fromDrawer")}>{iqd(made.refundIqd)}</Fact>
      </dl>
      <Button className="w-full font-bold" data-testid="return-print" onClick={print}>
        {t("back.print")}
      </Button>
      <Button
        variant="outline"
        className="mt-2 w-full font-bold"
        data-testid="return-next"
        onClick={() => view.open(null)}
      >
        {t("back.next")}
      </Button>
    </div>
  );
}

function Fact({ word, children }: { word: string; children: string }) {
  return (
    <div className="flex justify-between gap-3 py-2.5">
      <dt>{word}</dt>
      <dd className="font-bold tabular-nums">{children}</dd>
    </div>
  );
}
