-- ق-420 — a customer deletes his account: who he was goes, what he bought stays.
--
-- His row is kept, because orders, points and payments refer to it, and is emptied for good: the
-- constraints below refuse any of it back, and nothing new is written against it. Order numbers and
-- amounts are not touched, so no merchant's total changes.
--
-- rollback: loosened, plus two columns and a table the released code does not read. It never meets
-- a shopper without a phone except one who was erased, and he has no session to be read by.
ALTER TABLE "customers" ADD COLUMN "erased_at" TIMESTAMPTZ(6);
ALTER TABLE "customers" DROP CONSTRAINT "customers_guest_or_password";
ALTER TABLE "customers" ADD CONSTRAINT "customers_guest_or_password" CHECK (
  is_guest OR password_hash IS NOT NULL OR shopper_id IS NOT NULL OR erased_at IS NOT NULL
);
ALTER TABLE "customers" ADD CONSTRAINT "customers_erased_is_nobody" CHECK (
  erased_at IS NULL OR (
    num_nonnulls(email, phone, phone_normalized, password_hash, birth_date, shopper_id) = 0
    AND NOT is_active
  )
);

ALTER TABLE "shoppers" ADD COLUMN "erased_at" TIMESTAMPTZ(6);
ALTER TABLE "shoppers" ALTER COLUMN "phone_normalized" DROP NOT NULL;
ALTER TABLE "shoppers" ADD CONSTRAINT "shoppers_erased_is_nobody" CHECK (
  CASE WHEN erased_at IS NULL THEN phone_normalized IS NOT NULL
       ELSE num_nonnulls(phone_normalized, full_name, email, password_hash, gender,
                         avatar_object_key) = 0
            AND NOT is_active
  END
);

-- What an erasure still owes after its transaction: the pictures to delete, and a note kept outside
-- the database (the id alone), against which one restored from an older copy is read.
CREATE TABLE "customer_erasures" (
  "id"           UUID NOT NULL DEFAULT gen_random_uuid(),
  "subject_kind" TEXT NOT NULL,
  "subject_id"   UUID NOT NULL,
  "object_keys"  TEXT[] NOT NULL DEFAULT '{}',
  "created_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "completed_at" TIMESTAMPTZ(6),
  CONSTRAINT "customer_erasures_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "customer_erasures_subject_kind" CHECK (subject_kind IN ('shopper', 'customer'))
);
CREATE UNIQUE INDEX "customer_erasures_subject_key"
  ON "customer_erasures" ("subject_kind", "subject_id");
CREATE INDEX "customer_erasures_owed_idx"
  ON "customer_erasures" ("created_at") WHERE completed_at IS NULL;

-- An order, or a store's row, that was on its way in while the account was being deleted: it waits
-- for the deletion, then is refused. (FOR KEY SHARE is the lock its foreign key takes anyway.)
CREATE FUNCTION codiq_erased_customer_is_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  gone timestamptz;
BEGIN
  IF TG_TABLE_NAME = 'store_orders' THEN
    SELECT erased_at INTO gone FROM customers WHERE id = NEW.customer_id FOR KEY SHARE;
  ELSE
    SELECT erased_at INTO gone FROM shoppers WHERE id = NEW.shopper_id FOR KEY SHARE;
  END IF;
  IF gone IS NOT NULL THEN
    RAISE EXCEPTION 'CODIQ_ACCOUNT_ERASED' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER store_orders_customer_not_erased BEFORE INSERT ON "store_orders"
  FOR EACH ROW WHEN (NEW.customer_id IS NOT NULL)
  EXECUTE FUNCTION codiq_erased_customer_is_final();
CREATE TRIGGER customers_shopper_not_erased BEFORE INSERT ON "customers"
  FOR EACH ROW WHEN (NEW.shopper_id IS NOT NULL)
  EXECUTE FUNCTION codiq_erased_customer_is_final();

-- Two records may let go of whom they name, and of nothing else (as ق-405 did for two others):
-- the note on an order's step is emptied, and an event about a customer, his return or his review
-- loses the words written with it.
CREATE OR REPLACE FUNCTION codiq_prevent_order_status_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.note IS NULL
     AND to_jsonb(NEW) - 'note' = to_jsonb(OLD) - 'note' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'CODIQ_ORDER_STATUS_EVENT_IMMUTABLE'
    USING ERRCODE = '23514', DETAIL = 'Order status events are append-only';
END;
$$;

CREATE OR REPLACE FUNCTION codiq_prevent_store_audit_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM stores WHERE id = OLD.store_id) THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.metadata = '{}'::jsonb
     AND ((OLD.entity_type = 'customer'
           AND NEW.entity_label = 'زبون محذوف' AND NEW.entity_secondary IS NULL
           AND to_jsonb(NEW) - ARRAY['entity_label', 'entity_secondary', 'metadata']
             = to_jsonb(OLD) - ARRAY['entity_label', 'entity_secondary', 'metadata'])
       OR (OLD.entity_type IN ('return_request', 'product_review')
           AND to_jsonb(NEW) - 'metadata' = to_jsonb(OLD) - 'metadata')) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'CODIQ_AUDIT_EVENT_IMMUTABLE: store audit events are append-only'
    USING ERRCODE = '23514';
END;
$$;
