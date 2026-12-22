-- ق-403 — the governorates are one table, in Arabic and Kurdish, and there are nineteen of them.
--
-- The list was written twice in the database (a CHECK on the delivery rates, a function behind
-- three more) and once in the code. It is one table now; the four columns that name a governorate
-- are foreign keys to it, and `governorates.unit` / `market-foundation.integration` compare it
-- with `shared/geo/governorates.ts`, which the screens read.
--
-- Halabja joins as the nineteenth. Its district was listed under Sulaymaniyah: the row keeps its
-- id and moves, and the stores and addresses on it move with it (the keys are ON UPDATE CASCADE).
-- A store that delivered to Sulaymaniyah goes on delivering to Halabja, at the same price.
--
-- rollback: no column changes; the released code names eighteen keys, all still here, never calls
-- the function, and shows a Halabja row by its key.
CREATE TABLE "governorates" (
  "key"        TEXT     PRIMARY KEY,
  "name_ar"    TEXT     NOT NULL UNIQUE,
  "name_ku"    TEXT     NOT NULL UNIQUE,
  "sort_order" SMALLINT NOT NULL UNIQUE,
  CONSTRAINT "governorates_names_written" CHECK (btrim("name_ar") <> '' AND btrim("name_ku") <> '')
);

INSERT INTO "governorates" ("sort_order", "key", "name_ar", "name_ku") VALUES
  (1,  'Baghdad',       'بغداد',      'بەغدا'),
  (2,  'Basra',         'البصرة',     'بەسرە'),
  (3,  'Erbil',         'أربيل',      'هەولێر'),
  (4,  'Al Anbar',      'الأنبار',    'ئەنبار'),
  (5,  'Babylon',       'بابل',       'بابل'),
  (6,  'Dhi Qar',       'ذي قار',     'زیقار'),
  (7,  'Diyala',        'ديالى',      'دیالە'),
  (8,  'Dohuk',         'دهوك',       'دهۆک'),
  (9,  'Halabja',       'حلبجة',      'هەڵەبجە'),
  (10, 'Karbala',       'كربلاء',     'کەربەلا'),
  (11, 'Kirkuk',        'كركوك',      'کەرکووک'),
  (12, 'Maysan',        'ميسان',      'مەیسان'),
  (13, 'Muthanna',      'المثنى',     'موسەننا'),
  (14, 'Najaf',         'النجف',      'نەجەف'),
  (15, 'Nineveh',       'نينوى',      'نەینەوا'),
  (16, 'Al-Qadisiyyah', 'القادسية',   'قادسیە'),
  (17, 'Saladin',       'صلاح الدين', 'سەڵاحەدین'),
  (18, 'Sulaymaniyah',  'السليمانية', 'سلێمانی'),
  (19, 'Wasit',         'واسط',       'واست');

ALTER TABLE "delivery_rates" DROP CONSTRAINT "delivery_rates_iraqi_governorate";
ALTER TABLE "districts" DROP CONSTRAINT "districts_governorate_known";
ALTER TABLE "stores" DROP CONSTRAINT "stores_governorate_known";
ALTER TABLE "shopper_addresses" DROP CONSTRAINT "shopper_addresses_governorate_known";
DROP FUNCTION "codiq_is_governorate_key"(TEXT);

ALTER TABLE "delivery_rates" ADD CONSTRAINT "delivery_rates_governorate_fkey"
  FOREIGN KEY ("governorate") REFERENCES "governorates" ("key") ON DELETE RESTRICT;
ALTER TABLE "districts" ADD CONSTRAINT "districts_governorate_key_fkey"
  FOREIGN KEY ("governorate_key") REFERENCES "governorates" ("key") ON DELETE RESTRICT;
ALTER TABLE "stores" ADD CONSTRAINT "stores_governorate_key_fkey"
  FOREIGN KEY ("governorate_key") REFERENCES "governorates" ("key") ON DELETE RESTRICT;
ALTER TABLE "shopper_addresses" ADD CONSTRAINT "shopper_addresses_governorate_key_fkey"
  FOREIGN KEY ("governorate_key") REFERENCES "governorates" ("key") ON DELETE RESTRICT;

UPDATE "districts" SET "governorate_key" = 'Halabja', "name_ar" = 'مركز حلبجة', "sort_order" = 1
 WHERE "governorate_key" = 'Sulaymaniyah' AND "name_ar" = 'حلبجة';
INSERT INTO "districts" ("governorate_key", "name_ar", "sort_order") VALUES
  ('Halabja', 'خورمال', 2),
  ('Halabja', 'سيروان', 3),
  ('Halabja', 'بيارة', 4);

INSERT INTO "delivery_rates"
  ("store_id", "governorate", "amount_iqd", "is_enabled", "min_days", "max_days")
SELECT "store_id", 'Halabja', "amount_iqd", "is_enabled", "min_days", "max_days"
  FROM "delivery_rates" WHERE "governorate" = 'Sulaymaniyah';
UPDATE "store_couriers" SET "governorates" = array_append("governorates", 'Halabja')
 WHERE 'Sulaymaniyah' = ANY ("governorates");
