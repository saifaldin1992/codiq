/**
 * ق-567 — a number with its limits: `min`, `max` and `step` hold the form as they do in the
 * browser's own number box, said in Arabic, and the up and down keys change it.
 *
 * It is a line of text, not `type="number"`: browsers refuse ١٢٣ in that box, and one of them
 * writes it so. Its own file because few pages ask for a number, and the first page of each
 * surface is held to a size.
 */
import { useEffect, useImperativeHandle, useRef } from "react";
import type { ComponentProps, ElementType, KeyboardEvent } from "react";
import { t } from "@/i18n";
import { num } from "@/lib/locale";
import { latin, retype } from "./box";
import { TextField } from "./field";

type Props = ComponentProps<"input"> & {
  fieldSize?: "md" | "sm";
  /** The field it looks like: the outlined one, or a bare `input` with its own look. */
  as?: ElementType;
};
type Limits = Pick<Props, "min" | "max" | "step">;

/** The digits of a number box: no separators, one point, and a minus only where one may be. */
function numberOnly(typed: string, min: Props["min"]) {
  const text = latin(typed).replace(/[^\d.-]/g, "");
  const minus = text.startsWith("-") && !(Number(min) >= 0) ? "-" : "";
  const digits = text.replaceAll("-", "");
  return minus + (digits.split(".").length > 2 ? digits.replaceAll(".", "") : digits);
}

function outside(typed: string, { min, max, step }: Limits) {
  if (typed === "") return "";
  const by = Number(step ?? 1);
  const steps = (Number(typed) - Number(min ?? 0)) / by;
  if (!Number.isInteger(steps)) return by === 1 ? t("box.whole") : t("box.step", { step: num(by) });
  if (min !== undefined && Number(typed) < Number(min))
    return t("box.least", { min: num(Number(min)) });
  if (max !== undefined && Number(typed) > Number(max))
    return t("box.most", { max: num(Number(max)) });
  return "";
}

export function NumberField({ as: Field = TextField, ref, onChange, onKeyDown, ...rest }: Props) {
  const box = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => box.current!);
  const hold = () => box.current?.setCustomValidity(outside(box.current.value, rest));
  useEffect(hold);

  function arrows(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    const way = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!way || event.defaultPrevented || rest.readOnly) return;
    event.preventDefault();
    const { currentTarget: at } = event;
    const next = Number(at.value) + way * Number(rest.step ?? 1);
    const held = Math.min(Math.max(next, Number(rest.min ?? next)), Number(rest.max ?? next));
    at.setRangeText(String(held), 0, at.value.length, "end");
    at.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <Field
      autoComplete="off"
      inputMode="numeric"
      {...rest}
      ref={box}
      type="text"
      onKeyDown={arrows}
      onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
        retype(event.currentTarget, (typed) => numberOnly(typed, rest.min));
        hold();
        onChange?.(event);
      }}
    />
  );
}
