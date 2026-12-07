-- A store may ask an EXISTING staff identity to join its team; it can no longer
-- simply attach him (ق-228's residual, closed). The membership is created
-- switched off with `invited_at` set, and only the employee turns it on — by
-- signing in to that store with his own password and accepting. Declining
-- removes it. A pending invitation can never be an active membership.
ALTER TABLE store_staff_memberships ADD COLUMN invited_at timestamptz(6);
ALTER TABLE store_staff_memberships
  ADD CONSTRAINT store_staff_memberships_invitation_inactive CHECK (invited_at IS NULL OR is_active = false);

-- The employee is told by mail that a store invited him. Store-scoped, so the
-- store's own daily caps and reply-to apply like any operational notice.
INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('staff.invited', 'operational', 'دعوة موظّف مسجّل للانضمام إلى فريق متجر — يقبلها بتسجيل دخوله إلى ذلك المتجر.', 120)
ON CONFLICT (event_type) DO NOTHING;
