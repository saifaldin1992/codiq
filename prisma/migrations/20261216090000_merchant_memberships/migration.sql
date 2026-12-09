-- Phase 32 (ق-270, built in ق-276) — a team above the stores.
--
-- Three merchant-level roles. The OWNER is the merchant account itself and needs no row here.
-- A MANAGER works in every store the merchant has, with the full store permissions (the same set a
-- store_manager holds), including stores opened after he was added. An ACCOUNTANT reads the
-- merchant's finance (report, wallet, settlements) and nothing in any store.
--
-- The person is a `staff` identity, like a store employee: one person, one password, whatever
-- shops he works in. What differs is what the membership points at — the merchant, not a store.
CREATE TABLE merchant_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE RESTRICT,
  role_code TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT merchant_memberships_role_code CHECK (role_code IN ('manager', 'accountant')),
  CONSTRAINT merchant_memberships_removed_is_off CHECK (deleted_at IS NULL OR NOT is_active)
);
CREATE UNIQUE INDEX merchant_memberships_live_key
  ON merchant_memberships (merchant_id, staff_id) WHERE deleted_at IS NULL;
CREATE INDEX merchant_memberships_staff_idx ON merchant_memberships (staff_id);

-- A staff session is bound to exactly ONE membership: a store's (as since phase 14) or the
-- merchant's. A merchant-level session still names the store it is working in — the store routes
-- read it — and the guard checks on every request that the store belongs to that merchant.
ALTER TABLE staff_sessions ALTER COLUMN membership_id DROP NOT NULL;
ALTER TABLE staff_sessions
  ADD COLUMN merchant_membership_id UUID REFERENCES merchant_memberships(id) ON DELETE RESTRICT;
ALTER TABLE staff_sessions
  ADD CONSTRAINT staff_sessions_one_membership
  CHECK (num_nonnulls(membership_id, merchant_membership_id) = 1);
CREATE INDEX staff_sessions_merchant_membership_idx
  ON staff_sessions (merchant_membership_id) WHERE merchant_membership_id IS NOT NULL;

-- The owner's hand on his team is in the platform-wide audit trail of the merchant account.
-- (Store audit events stay per store; this team belongs to no single store.)
CREATE TABLE merchant_team_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,
  membership_id UUID NOT NULL REFERENCES merchant_memberships(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('added', 'role_changed', 'paused', 'resumed', 'removed')),
  detail JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX merchant_team_events_merchant_idx ON merchant_team_events (merchant_id, created_at DESC);
