/** The shopper's market cart, shared by the tab badge, the product page and the cart page. */
import { useEffect, useState } from "react";
import { accountCall, useShopper } from "./market-shopper";

export type CartLine = {
  id: string;
  product: {
    id: string;
    name: string;
    imageUrl: string | null;
    isPreorder: boolean;
    maxPerOrder: number | null;
  };
  variant: { id: string; name: string | null };
  addons: { id: string; name: string; priceIqd: number }[];
  quantity: number;
  unitPriceIqd: number;
  livePriceIqd: number;
  /** Marketplace M8a: the list price while «عرض الساعة» lowers it. */
  listPriceIqd: number | null;
  lineTotalIqd: number;
  available: number | null;
  problem:
    | null
    | "unavailable"
    | "addon_unavailable"
    | "out_of_stock"
    | "insufficient_stock"
    | "price_changed";
};
export type CartStore = {
  store: { slug: string; name: string; logoUrl: string | null; pickupEnabled: boolean };
  lines: CartLine[];
  subtotalIqd: number;
  leftToFreeIqd: number | null; // ق-524
  minOrderIqd: number | null; // ق-526
  leftToMinimumIqd: number;
  ready: boolean;
};
type MarketCart = { version: number; count: number; stores: CartStore[] };

let cart: MarketCart | null = null;
/** The last refresh failed and there is no cart to show: the cart page offers a retry. */
let failed = false;
const listeners = new Set<(next: MarketCart | null) => void>();
const failureListeners = new Set<(next: boolean) => void>();
function publish(next: MarketCart | null) {
  cart = next;
  listeners.forEach((listener) => listener(cart));
}
function setFailed(next: boolean) {
  failed = next;
  failureListeners.forEach((listener) => listener(failed));
}

/**
 * Answers arrive out of order: a refresh begun before an add can land after it and publish the
 * cart without the new line. Each request is numbered; an answer older than the one on screen
 * is dropped.
 */
let issued = 0;
let shown = 0;
async function inOrder(request: Promise<MarketCart>): Promise<MarketCart> {
  const seq = ++issued;
  const next = await request;
  if (seq > shown) {
    shown = seq;
    setFailed(false);
    publish(next);
  }
  return next;
}

export async function refreshCart() {
  const seq = issued + 1;
  try {
    await inOrder(accountCall<MarketCart>("/api/market/cart"));
  } catch {
    // A failed refresh keeps the cart he has; with none, the page says so instead of spinning.
    if (seq > shown && !cart) setFailed(true);
  }
}

/** Every cart write answers with the whole cart; publishing it keeps every screen in step. */
export function cartWrite(url: string, init: RequestInit) {
  return inOrder(accountCall<MarketCart>(url, init));
}

/** The cart on screen now (tests, and code outside React). */
export const marketCartNow = () => cart;
export const marketCartFailedNow = () => failed;

export function useMarketCartFailed() {
  const [current, setCurrent] = useState(failed);
  useEffect(() => {
    failureListeners.add(setCurrent);
    setCurrent(failed);
    return () => {
      failureListeners.delete(setCurrent);
    };
  }, []);
  return current;
}

export function useMarketCart() {
  const { shopper } = useShopper();
  const [current, setCurrent] = useState<MarketCart | null>(cart);
  useEffect(() => {
    listeners.add(setCurrent);
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  useEffect(() => {
    if (shopper) void refreshCart();
    else {
      shown = ++issued; // a signed-out cart is final: nothing in flight may repaint it
      publish(null);
    }
  }, [shopper?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return current;
}

export const PROBLEM_TEXT: Record<NonNullable<CartLine["problem"]>, string> = {
  unavailable: "لم يعد هذا المنتج متاحاً — احذفه من السلة",
  addon_unavailable: "إحدى الإضافات لم تعد متاحة — احذف المنتج وأضفه من جديد",
  out_of_stock: "نفد هذا الخيار",
  insufficient_stock: "الكمية المطلوبة أكبر من المتوفّر",
  price_changed: "تغيّر السعر منذ أضفته",
};
