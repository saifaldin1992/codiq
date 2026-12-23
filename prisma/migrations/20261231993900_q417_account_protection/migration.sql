-- ق-417 — an account's sign-in address changes when both mailboxes agree, and the account's own
-- address hears about its second factor.
CREATE TABLE email_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_kind text NOT NULL,
  -- No foreign key: a column cannot reference two identity tables (password_reset_tokens' rule).
  subject_id uuid NOT NULL,
  current_email text NOT NULL,
  new_email text NOT NULL,
  -- sha256 of each mailed token; the tokens are stored nowhere.
  current_token_hash text NOT NULL,
  new_token_hash text NOT NULL,
  current_confirmed_at timestamptz(6),
  new_confirmed_at timestamptz(6),
  expires_at timestamptz(6) NOT NULL,
  completed_at timestamptz(6),
  cancelled_at timestamptz(6),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT email_change_requests_kind CHECK (identity_kind IN ('platform_owner', 'shopper')),
  CONSTRAINT email_change_requests_differs CHECK (current_email <> new_email),
  -- The whole rule, held by the database: no change is complete without both confirmations.
  CONSTRAINT email_change_requests_both CHECK (
    completed_at IS NULL OR (current_confirmed_at IS NOT NULL AND new_confirmed_at IS NOT NULL)
  ),
  CONSTRAINT email_change_requests_one_end CHECK (completed_at IS NULL OR cancelled_at IS NULL)
);
CREATE UNIQUE INDEX email_change_requests_current_token_key
  ON email_change_requests (current_token_hash);
CREATE UNIQUE INDEX email_change_requests_new_token_key ON email_change_requests (new_token_hash);
CREATE INDEX email_change_requests_subject_idx
  ON email_change_requests (identity_kind, subject_id, created_at DESC);
-- One open request per account: a newer one replaces it.
CREATE UNIQUE INDEX email_change_requests_open_key
  ON email_change_requests (identity_kind, subject_id)
  WHERE completed_at IS NULL AND cancelled_at IS NULL;

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('account.email_change', 'operational', 'ق-417: رابطا تأكيد تغيير بريد الدخول، واحد إلى البريد الحالي وواحد إلى الجديد.', -90),
  ('account.security_notice', 'operational', 'ق-417: خبر أمان لصاحب الحساب: رموز تحقق غير صحيحة، أو تشغيل التحقق بخطوتين أو إيقافه.', -90)
ON CONFLICT (event_type) DO NOTHING;

ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'account.email_change', 'account.security_notice'
    )
  );
