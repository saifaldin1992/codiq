/** One line of the cart, with its steppers. */
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeleteButton } from "@/components/ui/icon-button";
import { t } from "@/i18n";
import { iqd } from "@/lib/locale";
import { QuantityBox } from "./QuantityBox";
import { type CartLine, lineLabel, money } from "./shared";
import type { TillView } from "./use-till";

export function CartRow({ line, till }: { line: CartLine; till: TillView }) {
  const { stepLine: onStep, setQuantity, removeLine, focusScan } = till;
  return (
    <li className="rounded-2xl border border-codiq-border px-3 py-2.5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-xs font-bold leading-5">
          {lineLabel(line.productName, line.variantName)}
        </p>
        <DeleteButton
          label={t("till.removeLine")}
          data-testid={`till-line-remove-${line.variantId}`}
          onClick={() => removeLine(line.variantId)}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            data-testid={`till-line-dec-${line.variantId}`}
            aria-label="إنقاص الكمية"
            onClick={() => onStep(line.variantId, -1)}
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <QuantityBox
            id={line.variantId}
            quantity={line.quantity}
            onSet={(quantity) => setQuantity(line.variantId, quantity)}
            done={focusScan}
          />
          <Button
            variant="outline"
            size="icon-sm"
            data-testid={`till-line-inc-${line.variantId}`}
            aria-label="زيادة الكمية"
            onClick={() => onStep(line.variantId, 1)}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
        <div className="text-end">
          <p className="text-[11px] tabular-nums text-codiq-text-muted">
            {money.format(line.unitPriceIqd)} × {money.format(line.quantity)}
          </p>
          <p className="text-sm font-bold tabular-nums">{iqd(line.quantity * line.unitPriceIqd)}</p>
        </div>
      </div>
    </li>
  );
}
