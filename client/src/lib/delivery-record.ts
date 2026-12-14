/**
 * Ideas study ج-12 — the chip's words: a refusal at the door outweighs everything else; then
 * the parcels taken; then «زبون جديد» for a first order. Nothing for a phone with several
 * orders still on their way — there is no record to show yet.
 */
import { arDeliveryRecord as words } from "@/i18n/ar-delivery-record";
import { numberFormat } from "@/lib/locale";

export type DeliveryRecord = { orders: number; delivered: number; refused: number };
type RecordTone = "danger" | "success" | "neutral";

const fill = (text: string, values: Record<string, number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => numberFormat.format(values[key] ?? 0));

function deliveredText(n: number) {
  if (n === 1) return words.delivered1;
  if (n === 2) return words.delivered2;
  return fill(n <= 10 ? words.deliveredFew : words.deliveredMany, { n });
}

export function deliveryRecordChip(
  record: DeliveryRecord | null | undefined
): { text: string; tone: RecordTone; title: string } | null {
  if (!record) return null;
  const { orders, delivered, refused } = record;
  const title = fill(words.title, { orders, delivered, refused });
  if (refused > 0) {
    const text = fill(words.refused, { refused, reached: delivered + refused });
    return { text, tone: "danger", title };
  }
  if (delivered > 0) return { text: deliveredText(delivered), tone: "success", title };
  if (orders <= 1) return { text: words.fresh, tone: "neutral", title };
  return null;
}
