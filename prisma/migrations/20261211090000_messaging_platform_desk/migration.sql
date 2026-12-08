-- Messaging slice ر-ب — the platform and its merchants (spec §٢ channel 2, §٦).
--
-- Modelled, as the owner asked, on Samsung's customer service:
--
--   * Each STORE has one conversation with the platform (Samsung's business support
--     answers a named account, not a person). It is opened in that store's name, so a
--     merchant who owns two stores has two — the isolation rule of ق-262 holds here too.
--     The store side is its OWNER: account, billing and compliance are his matters, not
--     an employee's.
--   * Announcements (Samsung Members «Notices») go to every merchant or to a segment
--     (plan, governorate). The recipients are fixed when it is sent, and the platform
--     sees how many have read it. Nobody replies to an announcement.
--   * Any message in a store–customer conversation can be REPORTED by the other side;
--     a report reaches the platform's moderators (`messages.moderate`), who see the one
--     reported message, and may remove it or dismiss the report.
--   * Either side may ESCALATE a store–customer conversation to Codiq support (Samsung's
--     «escalate to a supervisor»). Only then may a moderator open it — and every opening
--     is written to the platform audit log (spec §٢-١: the only exception, written and
--     audited).
--
-- Separate tables for channel 2, not a `kind` on `conversations` (a deviation from §٤,
-- on purpose): the customer inbox reads `conversations` by store, and a platform thread
-- in that table would be one forgotten `kind` filter away from a customer's list.

-- ── 1. The platform ↔ store conversation ─────────────────────────────────────────
CREATE TABLE platform_threads (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id           uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  status             text NOT NULL DEFAULT 'waiting_platform',
  platform_last_at   timestamptz(6),
  store_last_at      timestamptz(6),
  -- Read marks: the platform team shares one desk, the store is its owner.
  platform_read_at   timestamptz(6) NOT NULL DEFAULT 'epoch',
  store_read_at      timestamptz(6) NOT NULL DEFAULT 'epoch',
  store_notified_at  timestamptz(6),
  last_message_at    timestamptz(6) NOT NULL DEFAULT now(),
  created_at         timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT platform_threads_one_per_store UNIQUE (store_id),
  CONSTRAINT platform_threads_id_store_unique UNIQUE (id, store_id),
  CONSTRAINT platform_threads_status
    CHECK (status IN ('waiting_platform', 'waiting_store', 'closed'))
);
CREATE INDEX platform_threads_desk_idx ON platform_threads (status, last_message_at DESC, id DESC);
CREATE INDEX platform_threads_recent_idx ON platform_threads (last_message_at DESC, id DESC);

CREATE TABLE platform_thread_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id    uuid NOT NULL,
  store_id     uuid NOT NULL,
  author_kind  text NOT NULL,
  author_id    uuid NOT NULL,
  body         text NOT NULL,
  created_at   timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT platform_thread_messages_thread FOREIGN KEY (thread_id, store_id)
    REFERENCES platform_threads (id, store_id) ON DELETE CASCADE,
  CONSTRAINT platform_thread_messages_author
    CHECK (author_kind IN ('platform_owner', 'platform_staff', 'merchant')),
  CONSTRAINT platform_thread_messages_body CHECK (char_length(body) BETWEEN 1 AND 4000)
);
CREATE INDEX platform_thread_messages_thread_idx
  ON platform_thread_messages (thread_id, created_at DESC, id DESC);
CREATE INDEX platform_thread_messages_store_idx ON platform_thread_messages (store_id);

-- ── 2. Announcements ─────────────────────────────────────────────────────────────
CREATE TABLE platform_broadcasts (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title                 text NOT NULL,
  body                  text NOT NULL,
  -- The segment, as sent; both NULL = every active merchant.
  audience_plan         text,
  audience_governorate  text,
  recipients            integer NOT NULL,
  author_kind           text NOT NULL,
  author_id             uuid NOT NULL,
  created_at            timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT platform_broadcasts_title CHECK (char_length(title) BETWEEN 1 AND 120),
  CONSTRAINT platform_broadcasts_body CHECK (char_length(body) BETWEEN 1 AND 4000),
  CONSTRAINT platform_broadcasts_recipients CHECK (recipients >= 0),
  CONSTRAINT platform_broadcasts_author CHECK (author_kind IN ('platform_owner', 'platform_staff'))
);
CREATE INDEX platform_broadcasts_recent_idx ON platform_broadcasts (created_at DESC, id DESC);

CREATE TABLE platform_broadcast_recipients (
  broadcast_id  uuid NOT NULL REFERENCES platform_broadcasts (id) ON DELETE CASCADE,
  merchant_id   uuid NOT NULL REFERENCES merchants (id) ON DELETE CASCADE,
  read_at       timestamptz(6),
  created_at    timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcast_id, merchant_id)
);
CREATE INDEX platform_broadcast_recipients_merchant_idx
  ON platform_broadcast_recipients (merchant_id, created_at DESC, broadcast_id DESC);

-- ── 3. Reports on a store–customer message ───────────────────────────────────────
CREATE TABLE conversation_reports (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid NOT NULL,
  store_id         uuid NOT NULL,
  message_id       uuid NOT NULL REFERENCES conversation_messages (id) ON DELETE CASCADE,
  reporter_kind    text NOT NULL,
  reporter_id      uuid NOT NULL,
  reason           text NOT NULL,
  note             text,
  status           text NOT NULL DEFAULT 'open',
  decided_kind     text,
  decided_id       uuid,
  decided_at       timestamptz(6),
  created_at       timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT conversation_reports_conversation FOREIGN KEY (conversation_id, store_id)
    REFERENCES conversations (id, store_id) ON DELETE CASCADE,
  CONSTRAINT conversation_reports_reporter
    CHECK (reporter_kind IN ('shopper', 'customer', 'store')),
  CONSTRAINT conversation_reports_reason CHECK (reason IN ('abuse', 'spam', 'fraud', 'other')),
  CONSTRAINT conversation_reports_note CHECK (note IS NULL OR char_length(note) <= 500),
  CONSTRAINT conversation_reports_status CHECK (status IN ('open', 'dismissed', 'removed')),
  CONSTRAINT conversation_reports_decided
    CHECK ((status = 'open') = (decided_at IS NULL)
      AND (decided_at IS NULL) = (decided_kind IS NULL)
      AND (decided_at IS NULL) = (decided_id IS NULL)),
  CONSTRAINT conversation_reports_decider
    CHECK (decided_kind IS NULL OR decided_kind IN ('platform_owner', 'platform_staff')),
  -- One report per message per reporter: pressing twice is not two complaints.
  CONSTRAINT conversation_reports_once UNIQUE (message_id, reporter_kind, reporter_id)
);
CREATE INDEX conversation_reports_queue_idx ON conversation_reports (status, created_at DESC, id DESC);
CREATE INDEX conversation_reports_conversation_idx ON conversation_reports (conversation_id, store_id);

-- ── 4. Escalation to Codiq support ───────────────────────────────────────────────
ALTER TABLE conversations
  ADD COLUMN escalated_at timestamptz(6),
  ADD COLUMN escalated_by text,
  ADD COLUMN escalation_reason text,
  ADD COLUMN escalation_resolved_at timestamptz(6),
  ADD CONSTRAINT conversations_escalated_pair
    CHECK ((escalated_at IS NULL) = (escalated_by IS NULL)
      AND (escalated_at IS NULL) = (escalation_reason IS NULL)),
  ADD CONSTRAINT conversations_escalated_by
    CHECK (escalated_by IS NULL OR escalated_by IN ('shopper', 'customer', 'store')),
  ADD CONSTRAINT conversations_escalation_reason
    CHECK (escalation_reason IS NULL OR char_length(escalation_reason) BETWEEN 1 AND 500),
  ADD CONSTRAINT conversations_escalation_resolved
    CHECK (escalation_resolved_at IS NULL OR escalated_at IS NOT NULL);
CREATE INDEX conversations_escalated_idx ON conversations (escalated_at DESC, id DESC)
  WHERE escalated_at IS NOT NULL;

-- Codiq support writes into an escalated conversation as itself.
ALTER TABLE conversation_messages DROP CONSTRAINT conversation_messages_author_kind;
ALTER TABLE conversation_messages ADD CONSTRAINT conversation_messages_author_kind
  CHECK (author_kind IN ('shopper', 'customer', 'merchant', 'staff', 'assistant', 'support'));

-- ── 5. What the platform does here is audited ────────────────────────────────────
-- Mirrors PLATFORM_AUDIT_ENTITY_TYPES / PLATFORM_AUDIT_ACTIONS.
ALTER TABLE platform_audit_events DROP CONSTRAINT platform_audit_events_entity_type;
ALTER TABLE platform_audit_events ADD CONSTRAINT platform_audit_events_entity_type CHECK (entity_type IN
  ('merchant', 'plan', 'subscription', 'upgrade_request', 'settlement', 'ledger_adjustment',
   'registration_mode', 'platform_staff', 'brand', 'platform_contact', 'platform_account',
   'service', 'capability', 'availability_override', 'feature_flag', 'store',
   'maintenance_window', 'incident', 'setting', 'support_ticket', 'platform_coupon',
   'legal_document', 'conversation', 'platform_broadcast'));
ALTER TABLE platform_audit_events DROP CONSTRAINT platform_audit_events_action;
ALTER TABLE platform_audit_events ADD CONSTRAINT platform_audit_events_action CHECK (action IN
  ('registration_decided', 'registration_mode_changed', 'merchant_created_manually',
   'merchant_suspended', 'merchant_resumed',
   'subscription_assigned', 'plan_created', 'plan_updated', 'upgrade_request_decided',
   'settlement_created', 'adjustment_created', 'logo_changed', 'logo_cleared',
   'staff_created', 'staff_updated', 'staff_overrides_changed', 'staff_removed',
   'staff_totp_reset', 'contact_details_changed', 'owner_email_changed',
   'service_state_changed', 'capability_state_changed',
   'availability_override_set', 'availability_override_revoked',
   'feature_flag_changed', 'store_status_changed',
   'maintenance_window_scheduled', 'maintenance_window_cancelled',
   'incident_opened', 'incident_updated', 'incident_resolved',
   'setting_changed',
   'support_ticket_replied', 'support_ticket_escalated', 'support_ticket_closed',
   'platform_coupon_created', 'platform_coupon_updated', 'platform_coupon_stores_changed',
   'legal_document_published',
   'conversation_opened', 'conversation_support_replied', 'conversation_escalation_resolved',
   'message_report_decided', 'broadcast_sent'));

-- The store owner hears of the platform's reply the way he hears of a customer's.
INSERT INTO notification_event_kinds (event_type, kind, description) VALUES
  ('platform_message.unread', 'operational',
   'رسالة من فريق Codiq لم تُقرأ نصف ساعة — بريد واحد لكلّ رسالة جديدة إلى مالك المتجر.')
ON CONFLICT (event_type) DO NOTHING;
