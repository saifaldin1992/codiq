-- ق-552 — two more messages a store opens in its own WhatsApp: «لم يجب على الهاتف» to the customer,
-- and an order's facts to whoever carries it. The platform's switch for them is written here, off.
--
-- rollback: the released code writes the three names it knows, and they stay in the list; it names
-- a line of the log it does not know by its key.
SET lock_timeout = '5s';

ALTER TABLE order_whatsapp_sends DROP CONSTRAINT order_whatsapp_sends_template_ck;
ALTER TABLE order_whatsapp_sends ADD CONSTRAINT order_whatsapp_sends_template_ck
  CHECK (template_key IN ('order_created', 'courier_dispatched', 'order_completed', 'no_answer',
    'courier_parcel')) NOT VALID;
ALTER TABLE order_whatsapp_sends VALIDATE CONSTRAINT order_whatsapp_sends_template_ck;

INSERT INTO feature_flags (code, description, enabled_default)
VALUES ('whatsapp_ready_messages', 'رسائل واتساب جاهزة للزبون والمندوب', false)
ON CONFLICT (code) DO NOTHING;
