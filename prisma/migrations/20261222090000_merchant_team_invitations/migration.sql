-- Phase 32 (ق-270, ق-282): the owner may INVITE a person who already works on the
-- platform to his merchant team; he can never simply attach him (ق-228).
--
-- The invitation is a merchant membership created switched off with `invited_at`
-- set. Only the employee switches it on — by signing in at one of the merchant's
-- stores with his own password and accepting — within SEVEN DAYS of the
-- invitation (owner's decision أ). Declining removes it. The database holds the
-- consent rule: a pending invitation is never an active membership, whatever
-- code writes.

BEGIN;

ALTER TABLE merchant_memberships ADD COLUMN invited_at TIMESTAMPTZ(6);
ALTER TABLE merchant_memberships
  ADD CONSTRAINT merchant_memberships_invitation_inactive
  CHECK (invited_at IS NULL OR NOT is_active);

ALTER TABLE merchant_team_events DROP CONSTRAINT merchant_team_events_action_check;
ALTER TABLE merchant_team_events ADD CONSTRAINT merchant_team_events_action_check CHECK (
  action IN ('added', 'role_changed', 'paused', 'resumed', 'removed',
             'invited', 'invitation_accepted', 'invitation_declined')
);

-- Store-scoped like staff.invited: the mail names the store whose door he signs in at.
INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('merchant_team.invited', 'operational',
   'دعوة موظّف مسجّل للانضمام إلى فريق التاجر الإداري — يقبلها بتسجيل دخوله خلال سبعة أيّام.', 120)
ON CONFLICT (event_type) DO NOTHING;

COMMIT;
