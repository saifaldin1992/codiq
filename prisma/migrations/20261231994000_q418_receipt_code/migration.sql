-- ق-418 — a market order's receipt code belongs to its buyer: he reads it on his order's page, and
-- a conversation's card, which both sides read, never carries it.
CREATE OR REPLACE FUNCTION codiq_card_without_receipt_code()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.card := NEW.card - 'handoverCode';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS conversation_messages_no_receipt_code ON conversation_messages;
CREATE TRIGGER conversation_messages_no_receipt_code
  BEFORE INSERT OR UPDATE OF card ON conversation_messages
  FOR EACH ROW WHEN (NEW.card ? 'handoverCode')
  EXECUTE FUNCTION codiq_card_without_receipt_code();

UPDATE conversation_messages SET card = card - 'handoverCode' WHERE card ? 'handoverCode';
