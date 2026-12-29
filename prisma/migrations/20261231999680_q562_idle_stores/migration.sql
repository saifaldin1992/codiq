-- ق-562 — a store on the free plan that nobody has entered, ordered from or sold in for ninety days
-- is out of its shoppers' sight until somebody enters it. Nothing in it is touched.
--
-- stores
--   last_entered_at  the last sign-in of its merchant or one of his people. A store that is here
--                    already begins on the day of this release, a new one on the day it opens.
--   idle_hides_on    the day it goes, as the mail of a week before said it. NULL: nothing was said.
--   idle_hidden_at   when it went. A store put away is not active, whatever its status says.
--
-- rollback: the released code reads none of these columns. A store that went stays out of sight
-- until this release returns.
SET lock_timeout = '5s';

ALTER TABLE stores
  ADD COLUMN last_entered_at timestamptz(3) NOT NULL DEFAULT now(),
  ADD COLUMN idle_hides_on date,
  ADD COLUMN idle_hidden_at timestamptz(3);

-- The rule of ق-559, and the same for a store nobody enters.
CREATE OR REPLACE FUNCTION codiq_store_status_sync() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  was_active boolean;
  now_active boolean;
  put_away boolean;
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
  put_away := OLD.plan_hidden_at IS NOT NULL OR OLD.idle_hidden_at IS NOT NULL;
  now_active := CASE WHEN put_away AND NEW.is_active = OLD.is_active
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
  NEW.is_active := NEW.plan_hidden_at IS NULL AND NEW.idle_hidden_at IS NULL
    AND NEW.status NOT IN ('suspended', 'closed');
  RETURN NEW;
END
$$;

INSERT INTO notification_event_kinds (event_type, kind, description, priority) VALUES
  ('subscription.store_idle', 'operational',
   'ق-562: متجر مجاني لم يدخله أحد، واليوم الذي يختفي فيه عن الزبائن.', 100);
ALTER TABLE notification_outbox DROP CONSTRAINT notification_outbox_store_scope;
ALTER TABLE notification_outbox
  ADD CONSTRAINT notification_outbox_store_scope CHECK (
    store_id IS NOT NULL OR event_type IN (
      'auth.password_reset', 'trial.ending',
      'maintenance.scheduled', 'maintenance.ended', 'maintenance.cancelled',
      'shopper.email_confirm',
      'subscription.past_due', 'subscription.suspended', 'subscription.renewal_terms',
      'subscription.orders_near', 'subscription.orders_reached',
      'subscription.sales_near', 'subscription.sales_last',
      'subscription.features_stopping', 'subscription.plan_fit', 'subscription.store_idle',
      'account.email_change', 'account.security_notice',
      'account.registration_accepted', 'account.registration_refused',
      'identity.waiting', 'platform_message.received', 'platform.natural_use_passed'
    )
  );
