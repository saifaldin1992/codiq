-- ق-365 — why an order came back, chosen from a list (shared/orders/return-reasons.ts) so it can
-- be counted: the platform-wide delivery record counts only the reasons that are the customer's
-- doing. Carried on the «→ returned» event itself; every other edge leaves it NULL.
-- Additive and nullable: events written before the list existed carry no reason and count
-- against nobody.
ALTER TABLE "order_status_events" ADD COLUMN "reason_code" TEXT;

ALTER TABLE "order_status_events" ADD CONSTRAINT "order_status_events_reason_code_check" CHECK (
  "reason_code" IS NULL OR (
    "to_status" = 'returned' AND "reason_code" IN (
      'refused_at_door', 'unreachable', 'not_at_address', 'wrong_address', 'no_money',
      'denies_ordering', 'late_delivery', 'damaged_in_transit', 'courier_issue', 'store_withdrew',
      'changed_mind', 'defective', 'not_as_described', 'wrong_size', 'wrong_item_sent', 'other',
      'return_request'
    )
  )
);
