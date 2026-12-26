/** A size with this many left or fewer is nearly out, whatever alert its merchant set. */
export const FEW_LEFT = 3;

/** ق-533 — one line of the stock table: a size, what is on hand, reserved and left to sell. */
export type StockLine = {
  variantId: string;
  productId: string;
  name: string;
  /** The size and colour; null for a product of one kind. */
  option: string | null;
  sku: string;
  stockQuantity: number;
  reserved: number;
  available: number;
  /** A product of codes has as many as its codes: its number is not typed. */
  byCodes: boolean;
};
