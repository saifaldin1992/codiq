-- ق-559 — a smaller plan shows what it has room for, and keeps the rest for the plan that has.
--
-- merchant_subscriptions
--   counts_from  the month's counts of a merchant who moved to a smaller plan begin on that day;
--   fits_on      the day what the plan has no room for is put away. NULL: nothing waits.
-- plan_hidden_at, on what was put away: when. What each was before is kept beside it, so a plan
-- with room gives it back as it was. A store put away is not active, whatever its status says.
-- plan_choices   what the merchant chose to keep, by id. A kind he said nothing of is chosen for him.
--
-- rollback: the released code reads none of these columns. What was put away stays off, as a
-- draft product or a hidden category is, and it refuses to turn on until this release returns.
SET lock_timeout = '5s';

ALTER TABLE merchant_subscriptions
  ADD COLUMN counts_from timestamptz(3),
  ADD COLUMN fits_on timestamptz(3);
CREATE INDEX merchant_subscriptions_fits_on_idx ON merchant_subscriptions (fits_on)
  WHERE status = 'active' AND fits_on IS NOT NULL;

CREATE TABLE plan_choices (
  merchant_id  uuid PRIMARY KEY REFERENCES merchants (id) ON DELETE CASCADE,
  store_ids    uuid[] NOT NULL DEFAULT '{}',
  category_ids uuid[] NOT NULL DEFAULT '{}',
  product_ids  uuid[] NOT NULL DEFAULT '{}',
  seat_ids     uuid[] NOT NULL DEFAULT '{}',
  updated_at   timestamptz(3) NOT NULL DEFAULT now()
);

ALTER TABLE products
  ADD COLUMN plan_hidden_at timestamptz(3),
  ADD COLUMN plan_hidden_was_active boolean;
ALTER TABLE products ADD CONSTRAINT products_plan_hidden_stays_off
  CHECK (plan_hidden_at IS NULL OR NOT is_active) NOT VALID;
ALTER TABLE products VALIDATE CONSTRAINT products_plan_hidden_stays_off;
CREATE INDEX products_plan_hidden_idx ON products (store_id) WHERE plan_hidden_at IS NOT NULL;

ALTER TABLE product_categories
  ADD COLUMN plan_hidden_at timestamptz(3),
  ADD COLUMN plan_hidden_was_hidden boolean;
ALTER TABLE product_categories ADD CONSTRAINT product_categories_plan_hidden_stays_off
  CHECK (plan_hidden_at IS NULL OR hidden) NOT VALID;
ALTER TABLE product_categories VALIDATE CONSTRAINT product_categories_plan_hidden_stays_off;

ALTER TABLE store_staff_memberships ADD COLUMN plan_hidden_at timestamptz(3);
ALTER TABLE store_staff_memberships ADD CONSTRAINT store_staff_memberships_plan_hidden_stays_off
  CHECK (plan_hidden_at IS NULL OR NOT is_active) NOT VALID;
ALTER TABLE store_staff_memberships
  VALIDATE CONSTRAINT store_staff_memberships_plan_hidden_stays_off;
ALTER TABLE merchant_memberships ADD COLUMN plan_hidden_at timestamptz(3);
ALTER TABLE merchant_memberships ADD CONSTRAINT merchant_memberships_plan_hidden_stays_off
  CHECK (plan_hidden_at IS NULL OR NOT is_active) NOT VALID;
ALTER TABLE merchant_memberships VALIDATE CONSTRAINT merchant_memberships_plan_hidden_stays_off;

ALTER TABLE stores ADD COLUMN plan_hidden_at timestamptz(3);

-- The rule of 20260915120000 and ق-416, and over it: a store its plan has no room for is not
-- active. Its status is still what the merchant and the platform wrote.
CREATE OR REPLACE FUNCTION codiq_store_status_sync() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  was_active boolean;
  now_active boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'active' THEN
      NEW.is_active := NEW.status NOT IN ('suspended', 'closed');
      NEW.vacation_mode := (NEW.status = 'paused');
    ELSIF NOT NEW.is_active THEN
      NEW.status := 'suspended';
    ELSIF NEW.vacation_mode THEN
      NEW.status := 'paused';
    END IF;
    RETURN NEW;
  END IF;
  was_active := OLD.status NOT IN ('suspended', 'closed');
  now_active := CASE WHEN OLD.plan_hidden_at IS NOT NULL AND NEW.is_active = OLD.is_active
                     THEN was_active ELSE NEW.is_active END;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.vacation_mode := (NEW.status = 'paused');
  ELSIF now_active <> was_active OR NEW.vacation_mode <> OLD.vacation_mode THEN
    IF NOT now_active THEN NEW.status := 'suspended';
    ELSIF NEW.vacation_mode THEN NEW.status := 'paused';
    ELSE NEW.status := 'active';
    END IF;
  END IF;
  IF NEW.status <> 'suspended' THEN
    NEW.status_before_suspension := NULL;
    NEW.suspended_with_merchant := false;
  ELSIF OLD.status <> 'suspended' THEN
    NEW.status_before_suspension := OLD.status;
  END IF;
  NEW.is_active := NEW.plan_hidden_at IS NULL AND NEW.status NOT IN ('suspended', 'closed');
  RETURN NEW;
END
$$;

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.plan_fit', 'operational',
   'ق-559: ما لا تتسع له باقة التاجر الجديدة، ويوم يختفي، مرة عند النزول.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'subscription.features_stopping', 'subscription.plan_fit',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received', 'platform.natural_use_passed'
    )
  );
