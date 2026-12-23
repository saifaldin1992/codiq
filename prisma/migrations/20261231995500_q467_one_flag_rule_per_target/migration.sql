-- ق-467 (الشغلة 3) — one rollout rule for each flag, scope and target. «merchant» and «beta» name
-- the same target, a merchant, so they share its one place; «global» and «percentage» have no
-- target, so a flag has one of each. Of the rules already written for one target, the last stays:
-- it is what the owner said last.
--
-- rollback: the released code reads the rules as they are. Adding a second rule for a target is
-- refused by the index until the new code, which replaces the first, is back.
SET lock_timeout = '5s';

DELETE FROM feature_flag_rules AS older
USING feature_flag_rules AS newer
WHERE older.flag_id = newer.flag_id
  AND replace(older.scope, 'beta', 'merchant') = replace(newer.scope, 'beta', 'merchant')
  AND older.store_id IS NOT DISTINCT FROM newer.store_id
  AND older.merchant_id IS NOT DISTINCT FROM newer.merchant_id
  AND older.plan_id IS NOT DISTINCT FROM newer.plan_id
  AND (older.created_at, older.id) < (newer.created_at, newer.id);

CREATE UNIQUE INDEX feature_flag_rules_one_per_target ON feature_flag_rules (
  flag_id,
  replace(scope, 'beta', 'merchant'),
  COALESCE(store_id, merchant_id, plan_id, '00000000-0000-0000-0000-000000000000'::uuid)
);
