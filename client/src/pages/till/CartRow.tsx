/** One line of the cart, with its steppers. */
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { iqd } from "@/lib/locale";
import { type CartLine, lineLabel, money } from "./shared";
import type { TillView } from "./use-till";

export function CartRow({ line, onStep }: { line: CartLine; onStep: TillView["stepLine"] }) {
  return (
    <li className="rounded-2xl border border-codiq-border px-3 py-2.5">
      <p className="mb-2 text-xs font-bold leading-5">
        {lineLabel(line.productName, line.variantName)}
      </p>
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
          <span className="w-8 text-center text-sm font-bold tabular-nums">
            {money.format(line.quantity)}
          </span>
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
