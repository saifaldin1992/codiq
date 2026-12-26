/** ق-522 — which pieces, in what state, and why. */
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { IconButton } from "@/components/ui/icon-button";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { iqd, num } from "@/lib/locale";
import { TILL_RETURN_REASONS } from "@shared/pos/refund";
import { countOf, labelOf, owed, picked, type Sale, type SaleLine } from "./shared";
import type { ReturnView } from "./use-return";

type Props = { sale: Sale; view: ReturnView };

export function PickPieces({ sale, view }: Props) {
  const pickAll = () =>
    sale.lines.forEach((line) => view.pick(line, { quantity: line.quantity - line.returned }));
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <bdi dir="ltr" className="font-bold" data-testid="return-receipt">
          {sale.number}
        </bdi>
        <Button variant="outline" size="sm" onClick={() => view.open(null)}>
          {t("back.other")}
        </Button>
      </div>
      <ul className="divide-y divide-codiq-border">
        {sale.lines.map((line) => (
          <Line key={line.itemId} line={line} view={view} />
        ))}
      </ul>
      <Button variant="outline" size="sm" data-testid="return-all" onClick={pickAll}>
        {t("back.everything")}
      </Button>
      <Why view={view} />
      <Hand sale={sale} view={view} />
    </div>
  );
}

function Line({ line, view }: { line: SaleLine; view: ReturnView }) {
  const { quantity, damaged } = picked(view.picks, line);
  const left = line.quantity - line.returned;
  const name = labelOf(line);
  const step = (by: number) => view.pick(line, { quantity: quantity + by });
  return (
    <li className="py-3" data-testid={`return-line-${line.itemId}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold">{name}</p>
          <p className="text-xs text-codiq-text-muted">
            {t("back.bought", { count: num(line.quantity), price: iqd(line.unitPriceIqd) })}
          </p>
          {line.returned > 0 && (
            <p className="text-xs font-semibold text-codiq-warning">
              {t("back.already", { count: num(line.returned) })}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            icon={Minus}
            label={t("back.less", { name })}
            disabled={quantity === 0}
            onClick={() => step(-1)}
          />
          <b aria-live="polite" className="w-7 text-center tabular-nums">
            {num(quantity)}
          </b>
          <IconButton
            icon={Plus}
            label={t("back.more", { name })}
            disabled={quantity >= left}
            onClick={() => step(1)}
          />
        </div>
      </div>
      {quantity > 0 && (
        <div className="mt-2 flex gap-2">
          <Chip on={!damaged} onClick={() => view.pick(line, { damaged: false })}>
            {t("back.sound")}
          </Chip>
          <Chip on={damaged} onClick={() => view.pick(line, { damaged: true })}>
            {t("back.damaged")}
          </Chip>
        </div>
      )}
    </li>
  );
}

function Why({ view }: { view: ReturnView }) {
  return (
    <div role="group" aria-label={t("back.why")}>
      <p className="mb-2 text-sm font-bold">{t("back.why")}</p>
      <div className="flex flex-wrap gap-2">
        {TILL_RETURN_REASONS.map((why) => (
          <Chip
            key={why}
            on={view.reason === why}
            data-testid={`return-why-${why}`}
            onClick={() => view.because(why)}
          >
            {t(`back.why.${why}`)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Hand({ sale, view }: Props) {
  const { picks, reason, refused, sending, send } = view;
  const any = countOf(sale, picks, false) + countOf(sale, picks, true) > 0;
  const amount = iqd(any ? owed(sale, picks) : 0);
  const next = !any ? "back.pickPieces" : !reason ? "back.pickWhy" : "back.do";
  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-codiq-surface-sunken p-4">
        <p className="text-sm">
          {t("back.give")}
          {sale.discountIqd > 0 && (
            <span className="block text-xs text-codiq-text-muted">{t("back.giveHint")}</span>
          )}
        </p>
        <p data-testid="return-amount" className="text-2xl font-extrabold tabular-nums">
          {amount}
        </p>
      </div>
      <Notice tone="danger" testId="return-refused">
        {refused}
      </Notice>
      <Button
        className="w-full py-6 font-bold"
        data-testid="return-do"
        disabled={!any || !reason || sending}
        onClick={() => void send()}
      >
        {t(next, { amount })}
      </Button>
    </>
  );
}
