/**
 * Ideas study ك-4 — a product's scheduled sale, from the merchant's side. Instants travel as
 * ISO strings; the form's `datetime-local` value is the merchant's own clock.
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

type SaleState = "running" | "scheduled" | "ended";

export function saleState(sale: ProductSale, now = Date.now()): SaleState {
  if (new Date(sale.endsAt).getTime() <= now) return "ended";
  return new Date(sale.startsAt).getTime() > now ? "scheduled" : "running";
}

/** The price after `percent` off, rounded down to the dinar as the server charges it. */
export const salePrice = (priceIqd: number, percent: number) =>
  priceIqd - Math.ceil((priceIqd * percent) / 100);
