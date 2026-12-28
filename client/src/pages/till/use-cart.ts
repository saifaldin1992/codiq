/** ق-135, ق-520 — the cart. Any edit discards the ticket: an edited sale is a different sale. */
import { useCallback, useState } from "react";
import {
  type CartLine,
  type CatalogProduct,
  type CatalogVariant,
  parseIqd,
  priceNow,
} from "./shared";

export function useTillCart(freshTicket: () => void, focusScan: () => void) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountText, setDiscountText] = useState("");
  /** What «إفراغ» took away, until the next product. */
  const [cleared, setCleared] = useState<{ lines: CartLine[]; discountText: string } | null>(null);

  const addLine = useCallback(
    (product: CatalogProduct, variant: CatalogVariant) => {
      freshTicket();
      setCleared(null);
      setCart((prev) => {
        const existing = prev.find((line) => line.variantId === variant.id);
        if (existing)
          return prev.map((line) =>
            line.variantId === variant.id ? { ...line, quantity: line.quantity + 1 } : line
          );
        return [
          ...prev,
          {
            variantId: variant.id,
            productName: product.name,
            variantName: variant.name,
            sku: variant.sku,
            unitPriceIqd: priceNow(product, variant),
            quantity: 1,
          },
        ];
      });
      focusScan();
    },
    [focusScan, freshTicket]
  );

  function stepLine(variantId: string, delta: 1 | -1) {
    freshTicket();
    setCart((prev) =>
      prev
        .map((line) =>
          line.variantId === variantId ? { ...line, quantity: line.quantity + delta } : line
        )
        .filter((line) => line.quantity > 0)
    );
    focusScan();
  }

  function setQuantity(variantId: string, quantity: number) {
    freshTicket();
    setCart((prev) =>
      prev.map((line) => (line.variantId === variantId ? { ...line, quantity } : line))
    );
  }

  function removeLine(variantId: string) {
    freshTicket();
    setCart((prev) => prev.filter((line) => line.variantId !== variantId));
    focusScan();
  }

  const restore = useCallback((lines: CartLine[], text: string) => {
    setCart(lines);
    setDiscountText(text);
    setCleared(null);
  }, []);
  function undoClear() {
    if (!cleared) return;
    freshTicket();
    restore(cleared.lines, cleared.discountText);
    focusScan();
  }

  function clearCart() {
    freshTicket();
    setCleared({ lines: cart, discountText });
    setCart([]);
    setDiscountText("");
    focusScan();
  }

  const subtotal = cart.reduce((sum, line) => sum + line.quantity * line.unitPriceIqd, 0);
  const discount = Math.min(parseIqd(discountText), subtotal);
  const total = subtotal - discount;
  function editDiscount(text: string) {
    freshTicket();
    setDiscountText(text);
  }
  function settleDiscount() {
    setDiscountText(discount > 0 ? String(discount) : "");
  }
  /** The sale is recorded: the next one starts empty. */
  function emptyCart() {
    setCart([]);
    setDiscountText("");
  }

  const sums = { subtotal, discount, total };
  const typed = { discountText, editDiscount, settleDiscount };
  const lines = { addLine, stepLine, setQuantity, removeLine, restore };
  return { cart, ...lines, cleared, undoClear, clearCart, emptyCart, ...typed, ...sums };
}
