/**
 * Ideas study ك-4 — a product's scheduled sale, from the merchant's side, and the small date
 * helpers its form and the storefront's countdown share. Instants travel as ISO strings; the
 * form's `datetime-local` value is the merchant's own clock.
 */
import { dashboardApi } from "@/lib/dashboard-api";

export type ProductSale = { percent: number; startsAt: string; endsAt: string };

type Saved = { product: { id: string; sale: ProductSale | null } };

/** `url` is the product's `…/catalog/products/<id>/sale`, built where the catalog base is held. */
export function putProductSale(url: string, sale: ProductSale) {
  return dashboardApi<Saved>(url, {
    method: "PUT",
    body: JSON.stringify(sale),
  });
}

export function deleteProductSale(url: string) {
  return dashboardApi<Saved>(url, { method: "DELETE" });
}

/** An instant as a `datetime-local` value on this device's clock. */
export function toLocalInput(value: string | Date) {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type SaleState = "running" | "scheduled" | "ended";

export function saleState(sale: ProductSale, now = Date.now()): SaleState {
  if (new Date(sale.endsAt).getTime() <= now) return "ended";
  return new Date(sale.startsAt).getTime() > now ? "scheduled" : "running";
}

/** The price after `percent` off, rounded down to the dinar as the server charges it. */
export const salePrice = (priceIqd: number, percent: number) =>
  priceIqd - Math.ceil((priceIqd * percent) / 100);

/** Days, hours and minutes until `endsAt` (never negative). */
export function timeLeft(endsAt: string, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((new Date(endsAt).getTime() - now) / 60_000));
  return {
    days: Math.floor(minutes / 1440),
    hours: Math.floor((minutes % 1440) / 60),
    minutes: minutes % 60,
  };
}
