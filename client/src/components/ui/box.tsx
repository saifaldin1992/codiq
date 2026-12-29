/**
 * ق-567 — the bare box under `<TextField>` and `<Input>`. A phone or a number typed ١٢٣ on any
 * keyboard is shown and kept as 123, turned as it is typed, so a screen reads one kind of digit.
 * A box with limits or a step is `<NumberField>`.
 */
import type { ComponentProps } from "react";
import { toAsciiDigits } from "@shared/text/digits";

const OF_DIGITS = new Set(["numeric", "decimal", "tel"]);
export const latin = (typed: string) => toAsciiDigits(typed).replaceAll("\u066b", "."); // «٫»

/** Turns what is in the box, and keeps the place he is writing at. */
export function retype(box: HTMLInputElement, turned: (typed: string) => string) {
  const typed = turned(box.value);
  if (typed === box.value) return;
  const at = turned(box.value.slice(0, box.selectionStart ?? undefined)).length;
  box.value = typed;
  box.setSelectionRange(at, at);
}

export function Box(props: ComponentProps<"input">) {
  if (props.type !== "tel" && !OF_DIGITS.has(props.inputMode ?? "")) return <input {...props} />;
  return (
    <input
      {...props}
      onChange={(event) => {
        retype(event.currentTarget, latin);
        props.onChange?.(event);
      }}
    />
  );
}
