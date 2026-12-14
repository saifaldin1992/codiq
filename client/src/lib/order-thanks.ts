/**
 * Ideas study ج-9 — the platform's confirmation line, then the merchant's own words when the
 * store wrote some («شكراً لطلبك، نتصل بك خلال ساعة»).
 */
import { arOrderThanks } from "@/i18n/ar-order-thanks";

export const withThanks = (line: string, thanks: string | undefined): string =>
  thanks ? `${line} ${thanks}` : line;

/** ق-232: a guest whose number already has orders lands on «أين طلبي؟», prefilled. */
export const guestPlacedLine = (orderNumber: string): string =>
  arOrderThanks.guestPlaced.replace("{order}", orderNumber);
