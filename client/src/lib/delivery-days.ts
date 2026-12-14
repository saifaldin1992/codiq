/**
 * Ideas study ج-7 — «يصلك خلال ١–٣ أيّام»: the merchant's window for a governorate, in the words a
 * shopper reads before he pays. Arabic counts change their noun: يوم، يومين، ٣–١٠ أيّام، ١١+ يوماً.
 */
import type { DeliveryDays } from "@shared/storefront/delivery-days";
import { arDeliveryDays as words } from "@/i18n/ar-delivery-days";
import { numberFormat } from "@/lib/locale";

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

export function deliveryWindowText(days: DeliveryDays | null | undefined) {
  if (!days) return null;
  const { min, max } = days;
  if (max === 0) return words.sameDay;
  if (min === max && max === 1) return words.oneDay;
  if (min === max && max === 2) return words.twoDays;
  const n =
    min === max
      ? numberFormat.format(max)
      : `${numberFormat.format(min)}–${numberFormat.format(max)}`;
  return fill(words.within, { days: fill(max <= 10 ? words.few : words.many, { n }) });
}
