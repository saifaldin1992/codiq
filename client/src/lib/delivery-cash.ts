/** ق-413 — the words of «نقد التوصيل», filled with their values. */
import { arDeliveryCash } from "@/i18n/ar-delivery-cash";

export function cashText(key: keyof typeof arDeliveryCash, values: Record<string, string> = {}) {
  return arDeliveryCash[key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
}
