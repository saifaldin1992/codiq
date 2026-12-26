SET lock_timeout = '5s';
-- ق-527: what the platform's owner is mailed about: the server's own faults, counted by the hour;
-- the last backup; and the devices his account and his team's have signed in from.
CREATE TABLE platform_fault_hours (
  hour            timestamptz(3) PRIMARY KEY,
  faults          integer NOT NULL CHECK (faults > 0),
  last_place      text NOT NULL,
  last_request_id text
);
CREATE TABLE platform_backups (
  finished_at timestamptz(3) PRIMARY KEY,
  bytes       bigint NOT NULL CHECK (bytes > 0)
);
CREATE TABLE platform_known_devices (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_owner_id uuid REFERENCES platform_owners(id) ON DELETE CASCADE,
  platform_staff_id uuid REFERENCES platform_staff(id) ON DELETE CASCADE,
  device_hash       text NOT NULL,
  created_at        timestamptz(3) NOT NULL DEFAULT now(),
  last_used_at      timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT platform_known_devices_one_account
    CHECK (num_nonnulls(platform_owner_id, platform_staff_id) = 1),
  CONSTRAINT platform_known_devices_owner_once UNIQUE (platform_owner_id, device_hash),
  CONSTRAINT platform_known_devices_staff_once UNIQUE (platform_staff_id, device_hash)
);
CREATE INDEX platform_known_devices_used_idx ON platform_known_devices (last_used_at);
ALTER TABLE platform_health_alerts DROP CONSTRAINT platform_health_alerts_kind;
ALTER TABLE platform_health_alerts ADD CONSTRAINT platform_health_alerts_kind CHECK
  (kind IN ('outbox_dead_letters', 'outbox_stalled', 'outbox_failing', 'server_faults', 'backup_late'));
