-- ق-508 (الشغلة 108) — «الهوية البصرية»: Codiq's own colours, font, buttons, logo and icon. Each
-- publish adds a version and edits none, so any earlier one can be brought back. The logo the
-- owner had already uploaded becomes the first version.
--
-- rollback: added. The released code reads the logo from platform_settings, which stays as it is.
SET lock_timeout = '5s';

CREATE TABLE platform_identity_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version integer NOT NULL,
  accent text NOT NULL,
  live text NOT NULL,
  font text NOT NULL,
  buttons text NOT NULL,
  logo jsonb,
  icon jsonb,
  author_label text NOT NULL,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  CONSTRAINT platform_identity_versions_version CHECK (version > 0),
  CONSTRAINT platform_identity_versions_colours
    CHECK (accent ~ '^#[0-9a-f]{6}$' AND live ~ '^#[0-9a-f]{6}$'),
  CONSTRAINT platform_identity_versions_font
    CHECK (font IN ('pulse', 'rubik', 'cairo', 'tajawal', 'almarai')),
  CONSTRAINT platform_identity_versions_buttons CHECK (buttons IN ('pill', 'rounded', 'square'))
);
CREATE UNIQUE INDEX platform_identity_versions_number ON platform_identity_versions(version);

INSERT INTO platform_identity_versions
  (version, accent, live, font, buttons, logo, author_label, created_at)
SELECT 1, '#1450ff', '#12c76a', 'pulse', 'pill', value::jsonb, 'كودك', updated_at
FROM platform_settings
WHERE key = 'platform.logo' AND value ~ '^\{"objectKey":".*\}$';
