-- ق-416 — names that begin with the platform's own are its own, and a store that a suspension
-- stopped comes back to the state it had before it.
INSERT INTO reserved_store_slugs (slug, reason) VALUES ('market', 'platform surface')
ON CONFLICT (slug) DO NOTHING;

-- The same rule as services/reserved-slugs.ts. A row that carries such a name keeps it: the
-- trigger fires on INSERT, and on UPDATE only when the value changes.
CREATE OR REPLACE FUNCTION codiq_is_reserved_store_slug(label text) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT lower(label) LIKE 'codiq%'
      OR EXISTS (SELECT 1 FROM reserved_store_slugs WHERE slug = lower(label))
$$;
CREATE OR REPLACE FUNCTION codiq_guard_reserved_store_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.slug IS DISTINCT FROM OLD.slug)
     AND codiq_is_reserved_store_slug(NEW.slug) THEN
    RAISE EXCEPTION 'CODIQ_RESERVED_STORE_SLUG: % is reserved for the platform', NEW.slug USING ERRCODE = '23514';
  END IF;
  IF (TG_OP = 'INSERT' OR NEW.default_subdomain IS DISTINCT FROM OLD.default_subdomain)
     AND codiq_is_reserved_store_slug(NEW.default_subdomain) THEN
    RAISE EXCEPTION 'CODIQ_RESERVED_STORE_SLUG: % is reserved for the platform', NEW.default_subdomain USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- What a suspended store was before, and whether it was stopped with its merchant (and so comes
-- back with him) or by a decision of its own.
ALTER TABLE stores
  ADD COLUMN status_before_suspension text,
  ADD COLUMN suspended_with_merchant boolean NOT NULL DEFAULT false;
ALTER TABLE stores ADD CONSTRAINT stores_status_before_suspension CHECK (
  status_before_suspension IS NULL
  OR (status = 'suspended'
      AND status_before_suspension IN ('active', 'paused', 'maintenance', 'closed'))
);
ALTER TABLE stores ADD CONSTRAINT stores_suspended_with_merchant CHECK (
  NOT suspended_with_merchant OR status = 'suspended'
);

-- The trigger of ق-249, and the memory: whoever writes the status, by either column, the state it
-- leaves is remembered on the way in and forgotten on the way out.
CREATE OR REPLACE FUNCTION codiq_store_status_sync() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.is_active := NEW.status NOT IN ('suspended', 'closed');
    NEW.vacation_mode := (NEW.status = 'paused');
  ELSIF NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.vacation_mode IS DISTINCT FROM OLD.vacation_mode THEN
    IF NOT NEW.is_active THEN NEW.status := 'suspended';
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
  RETURN NEW;
END
$$;

-- A merchant already suspended gets his stores back when he is resumed.
UPDATE stores s SET suspended_with_merchant = true
  FROM merchants m
 WHERE m.id = s.merchant_id AND s.status = 'suspended'
   AND m.approval_status = 'approved' AND NOT m.is_active;
