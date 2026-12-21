/** «السلات المتروكة»: the shapes the panel reads — split from AbandonedCartsPanel.tsx (size). */
export type Settings = {
  masterEnabled: boolean;
  enabled: boolean;
  windowHours: number;
  recoveryCouponId: string | null;
  recoveryCouponCode: string | null;
  recoveryCouponActive: boolean | null;
};
export type CouponOption = { id: string; code: string; isActive: boolean };
type CartRow = {
  id: string;
  ownerKind: string;
  customerName: string | null;
  hasEmail: boolean;
  itemCount: number;
  totalIqd: number;
  lastActivityAt: string;
  message: { status: string; createdAt: string } | null;
};
export type PanelData = {
  windowHours: number;
  carts: CartRow[];
  stats: { sent: number; recovered: number };
};
