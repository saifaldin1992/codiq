-- ق-553 — the platform's switch that stops the messaging between buyers and stores and sends the
-- two sides to WhatsApp: written here, off.
--
-- rollback: the released code knows no switch of this name.
SET lock_timeout = '5s';

INSERT INTO feature_flags (code, description, enabled_default)
VALUES ('messages_by_whatsapp', 'إيقاف المراسلة داخل المنصة وتحويلها إلى واتساب', false)
ON CONFLICT (code) DO NOTHING;
