/** ق-532 — one change over many prices, counted the same on the screen and in its test. */
export type PriceAction = "set" | "up" | "down";

/** A percent lands on the nearest quarter thousand: the smallest note a shop gives back. */
const STEP = 250;

export function priceAfter(price: number, action: PriceAction, value: number) {
  if (action === "set") return value;
  const exact = price * (1 + (action === "up" ? value : -value) / 100);
  // A price under the step is not rounded away to nothing.
  return Math.round(exact / STEP) * STEP || Math.round(exact);
}

/** Whether the value written makes sense for the action: a percent off is under a hundred. */
export const usableValue = (action: PriceAction, value: number | null): value is number =>
  value !== null && value > 0 && value <= { set: 2_000_000_000, up: 1000, down: 99 }[action];
