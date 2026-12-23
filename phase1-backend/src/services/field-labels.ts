/**
 * The Arabic a person reads for a field named in a refusal.
 *
 * Validation messages used to name the JSON key («priceIqd must be a
 * non-negative integer»); the merchant and the shopper read Arabic everywhere
 * else, so the key is translated here and the CODE — which clients and tests
 * match on — is left untouched.
 */
import { ORDER_STATUS_LABELS_AR } from "./order-status-labels.js";

const FIELD_LABELS: Record<string, string> = {
  sku: "الرمز (SKU)",
  name: "الاسم",
  description: "الوصف",
  priceIqd: "السعر",
  stockQuantity: "المخزون",
  lowStockThreshold: "حدّ تنبيه المخزون",
  reason: "السبب",
  code: "الرمز",
  from: "تاريخ البداية",
  to: "تاريخ النهاية",
  startsAt: "تاريخ البداية",
  endsAt: "تاريخ النهاية",
  courierName: "اسم المندوب",
  trackingNumber: "رقم الشحنة",
  courier: "المندوب",
  maxUsesTotal: "الحد الأقصى للاستعمال",
  maxUsesPerCustomer: "الحد لكل زبون",
  minSubtotalIqd: "الحد الأدنى للطلب",
  percentOff: "النسبة",
  amountOffIqd: "المبلغ",
  maxDiscountIqd: "أقصى خصم",
  position: "الترتيب",
  expectedStockQuantity: "المخزون المتوقع",
  recipientName: "اسم المستلم",
  fullAddress: "العنوان",
  city: "المدينة",
  landmark: "أقرب نقطة دالة",
  governorate: "المحافظة",
};

export function fieldLabel(field: string): string {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  const head = field.split(".")[0] ?? field;
  return FIELD_LABELS[head] ? `${FIELD_LABELS[head]} (${field.slice(head.length + 1)})` : field;
}

export function orderStatusLabel(status: unknown): string {
  return ORDER_STATUS_LABELS_AR[String(status)] ?? String(status ?? "");
}
