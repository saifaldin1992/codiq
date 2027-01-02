/** ق-520 — a line's quantity, typed: forty pieces are not thirty-nine presses. */
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";
import { toAsciiDigits } from "@shared/text/digits";
import { wholeNumber } from "@/lib/whole-number";

/** Four digits: a barcode scanned while the box is open is no quantity. */
const MOST = 9999;

type Props = { id: string; quantity: number; onSet: (quantity: number) => void; done: () => void };

export function QuantityBox({ id, quantity, onSet, done }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  function settle() {
    const wanted = typed === null ? null : wholeNumber(typed);
    if (wanted && wanted <= MOST && wanted !== quantity) onSet(wanted);
    setTyped(null);
  }
  return (
    <Input
      data-testid={`till-line-qty-${id}`}
      aria-label={t("till.quantity")}
      inputMode="numeric"
      autoComplete="off"
      value={typed ?? String(quantity)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setTyped(toAsciiDigits(event.target.value).replace(/\D/g, ""))}
      onBlur={settle}
      onKeyDown={(event) => {
        // «حصّل» by its key: the sale it opens has this quantity in it.
        if (event.key === "F2" || event.ctrlKey) return settle();
        if (event.key !== "Enter") return;
        event.preventDefault();
        settle();
        done();
      }}
      className="h-9 w-14 rounded-xl px-1 text-center text-sm font-bold tabular-nums"
    />
  );
}
