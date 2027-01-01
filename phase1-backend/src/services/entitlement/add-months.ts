/**
 * Calendar months, clamped: 31 January + 1 month is 28/29 February, not 3 March. `anchorDay` is the
 * day the subscription is due on (ق-347): 28 February + 1 month is 31 March for a subscription due
 * on the 31st, not 28 March — the clamp is one month's, not every month's after it.
 */
export function addMonths(from: Date, months: number, anchorDay = from.getUTCDate()): Date {
  const result = new Date(from);
  const day = anchorDay;
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}
