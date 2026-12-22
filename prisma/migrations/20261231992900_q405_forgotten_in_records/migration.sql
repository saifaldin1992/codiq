-- ق-405 — a record keeps what happened and can let go of whom.
--
-- Two records name a customer: the WhatsApp message a merchant opened (his number and the words)
-- and the number a merchant looked up. When he asks to be forgotten those columns are emptied and
-- the rest of the row — which store, which order, who did it and when — stays as it was written.
-- Emptied is the only change allowed: another value, a value put back, or a deletion is refused.
--
-- rollback: only loosened — the released code always writes a value and never reads the column of
-- an emptied row by itself.
ALTER TABLE "order_whatsapp_sends"
  ALTER COLUMN "recipient_phone" DROP NOT NULL,
  ALTER COLUMN "message_body" DROP NOT NULL;
ALTER TABLE "customer_reliability_lookups" ALTER COLUMN "phone_normalized" DROP NOT NULL;

DROP TRIGGER order_whatsapp_sends_append_only ON "order_whatsapp_sends";
CREATE TRIGGER order_whatsapp_sends_append_only BEFORE UPDATE OR DELETE ON "order_whatsapp_sends"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only('recipient_phone', 'message_body');
DROP TRIGGER customer_reliability_lookups_append_only ON "customer_reliability_lookups";
CREATE TRIGGER customer_reliability_lookups_append_only
  BEFORE UPDATE OR DELETE ON "customer_reliability_lookups"
  FOR EACH ROW EXECUTE FUNCTION codiq_append_only('phone_normalized');
