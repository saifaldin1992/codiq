-- ق-473 (الشغلة 23) — «أكّد ويه الزبون»: each time the store asks the customer about an order, a
-- row says what came of it and who asked. The rows are the order's record and none is rewritten;
-- `is_current` stands on the newest. A table of its own, not a column of `store_orders`: the
-- customer's page is built from that row, and this is the store's note.
--
-- rollback: the released code names none of this; the marks stay as they are until the new code
-- is back.
SET lock_timeout = '5s';

CREATE TABLE order_contact_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  order_id uuid NOT NULL,
  mark text NOT NULL,
  is_current boolean NOT NULL DEFAULT true,
  actor_kind text NOT NULL,
  actor_id uuid NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT order_contact_marks_known CHECK (mark IN ('confirmed', 'no_answer', 'postponed')),
  CONSTRAINT order_contact_marks_order_store_fk FOREIGN KEY (order_id, store_id)
    REFERENCES store_orders(id, store_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX order_contact_marks_one_current ON order_contact_marks(order_id)
  WHERE is_current;
CREATE INDEX order_contact_marks_store_order_idx
  ON order_contact_marks(store_id, order_id, created_at);
