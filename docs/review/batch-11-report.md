# تقرير الدفعة ١١ — قاعدة البيانات

## الخلاصة

**فُحص المخطّط والهجرات الـ١٠٥ القائمة عبر كتالوج Postgres نفسه** بعد تطبيقها كلّها — ما يعمل فعلاً لا ما يقوله المخطّط — عن كلّ مفتاح وفهرس وقيد وعمود مال (السجلّ: [batch-11-database.md](batch-11-database.md)). الهجرات القديمة مطبَّقة في الإنتاج فلا تُعدَّل؛ بُحث فيها عن الأنماط الخطرة ولم تُقرأ سطراً سطراً، والسجلّ يقول ذلك. أُغلقت بتشغيل محلّيّ لكلّ خطوات CI: **٢١٤ خطوة نجحت** (بعد إصلاح اختبار واحد من اختباراتها هي: مجسّ القيد الماليّ كان يعتمد على صفوف تركتها اختبارات سابقة، فصار يبني صفوفه).

| الدرجة | العدد | النتائج |
|---|---|---|
| مهمّ | ٢ | ق-٢ خمسة عشر مفتاحاً تقبل صفّاً من متجر آخر — منها القيد الماليّ (جُرِّب: قُبل). ق-٣ ثلاثة مبالغ في دفتر القيود تقبل السالب، وحالة الدفع نصّ حرّ |
| تحسين | ١ | ق-١ أحد عشر مفتاحاً أجنبياً بلا فهرس يبحث فيها الحذف الحقيقيّ (٢٢٫٩ ← ٠٫٠٦ ملّي ثانية لكلّ منتج على الحجوزات) |
| أُسقط بعد التحقّق | ١ | بريد موظّفي المنصّة — مُشغِّل يصغّره أصلاً |
| حدّ مكتوب بلا إصلاح | ١ | أعمدة المال `integer` (أقصاها ~٢٫١ مليار د.ع لتسوية واحدة) |

| الإصلاح | الهجرة | الاختبار (فشل قبل، نجح بعد) |
|---|---|---|
| ق-١ فهارس المفاتيح | `20261128090000_fk_lookup_indexes` | `fk-index` — ١١ مفتاحاً |
| ق-٢ حارس المتجر | `20261128100000_store_match_guards` | `fk-store` — ١٥ مفتاحاً، ومجسّ القيد الماليّ |
| ق-٣ قيود المال والحالة | `20261129090000_money_and_state_checks` | `db-checks` — ٤ حالات |

**لا تغيير يراه الناس:** كلّ ما أُضيف يرفض ما لا يكتبه التطبيق أصلاً، و`NOT VALID` حيث يمكن ألّا يُعطِّل صفٌّ قديم النشر. اختباران قديمان كانا يكتبان حالة دفع لا يكتبها التطبيق (`pending`) فصارا يكتبان القيمة الحقيقيّة.

**ملاحظة النطاق:** نطاق الكومِتات أدناه يشمل كومِتين من الدفعة ١٢ وقعا بينها (`a068734`، `50532a3`).

**الكومِتات:** ٧ · **الملفّات:** ١٦ · **أسطر أُضيفت:** ١٬٠٥٠ · **أسطر حُذفت:** ١٢٢

المدى: `5d99ed4..37e9a7d` — أعيد توليده بـ `node tools/review-report.mjs --from 5d99ed4 --to 37e9a7d …`

## 5d99ed4 — fix(db): an index for every foreign key a hard delete looks up

التاريخ: 2026-11-28

> Postgres indexes the referenced side of a key, never the referencing side.
> Deleting a parent row makes it look the children up by the key's columns, and
> with no index leading with them that is a full scan of the child per deleted
> row. The app hard-deletes products and categories (the trash purge), images,
> and notification rows (retention); eleven keys into them had no such index.
> Measured at 300,000 rows: inventory_movements 2.3 ms per deleted product ->
> 0.04 ms; inventory_reservations 22.9 ms -> 0.06 ms, at ~3 us more per write
> (the reservations index was once refused for write cost; the measurement is
> now recorded beside that note in the schema).
> fk-index.integration.mjs (pnpm fk:index, in CI) asks pg_constraint and
> pg_index: it failed with the eleven keys before the migration, passes after.
> Opens the batch 11 log.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 788–790 |
| `docs/PROJECT_STATE.md` | عُدّل | 1 | 1 | 39 ← 39 |
| `docs/review/batch-11-database.md` | أُضيف | 125 | 0 | — ← 1–125 |
| `package.json` | عُدّل | 1 | 0 | — ← 100 |
| `phase1-backend/tests/fk-index.integration.mjs` | أُضيف | 52 | 0 | — ← 1–52 |
| `prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql` | أُضيف | 23 | 0 | — ← 1–23 |
| `prisma/schema.prisma` | عُدّل | 19 | 0 | — ← 637، — ← 746، — ← 778، — ← 997، — ← 1090–1097، — ← 1104، — ← 1341، — ← 1427، — ← 1743، — ← 2746، — ← 2954، — ← 2994 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index e7272ce..ca0bc81 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -787,2 +787,5 @@ jobs:
 
+      - name: "Integration — review batch 11: an index for every key a hard delete looks up"
+        run: pnpm fk:index
+
       - name: "Integration — 19-ب (ق-143) platform staff: identity, permissions, audit"
diff --git a/docs/PROJECT_STATE.md b/docs/PROJECT_STATE.md
index 35a2153..17d963b 100644
--- a/docs/PROJECT_STATE.md
+++ b/docs/PROJECT_STATE.md
@@ -38,3 +38,3 @@
 |---|---|
-| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٥ هجرة** في المستودع حتى `20261123090000_maintenance_cancelled_notice` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
+| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٦ هجرة** في المستودع حتى `20261128090000_fk_lookup_indexes` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
 | الهويات | **خمس هويات جلسات منفصلة**: `platform_owner` · `platform_staff` · `merchant` · `staff` · `customer` — وكل تبديل هوية يسقط إلى الزبون بصمت |
diff --git a/docs/review/batch-11-database.md b/docs/review/batch-11-database.md
new file mode 100644
index 0000000..b326dd7
--- /dev/null
+++ b/docs/review/batch-11-database.md
@@ -0,0 +1,125 @@
+# سجلّ الدفعة ١١ — قاعدة البيانات
+
+النطاق (الخطّة §٣، الدفعة ١١): `prisma/schema.prisma` و`prisma/migrations/**` — القيود والفهارس والمفاتيح. الإصلاح هجرة جديدة، لا تعديل هجرة قديمة طُبِّقت.
+
+الطريقة: يُقرأ كلّ ملفّ، ثمّ يُسأل كتالوج Postgres نفسه بعد تطبيق الهجرات كلّها على قاعدة فارغة — ما يعمل فعلاً، لا ما يقوله المخطّط.
+
+| الملفّ | الأسطر | قُرئ في | النتائج |
+|---|---|---|---|
+| `prisma/schema.prisma` | 2824 | — | قيد القراءة |
+| `prisma/migrations/20260816193500_phase1_identity_foundation/migration.sql` | 164 | — | قيد القراءة |
+| `prisma/migrations/20260816203000_merchant_store_session_boundary/migration.sql` | 27 | — | قيد القراءة |
+| `prisma/migrations/20260816211500_store_scoped_catalog_and_orders/migration.sql` | 37 | — | قيد القراءة |
+| `prisma/migrations/20260817093000_store_scoped_product_management/migration.sql` | 81 | — | قيد القراءة |
+| `prisma/migrations/20260817201500_order_lifecycle_8a/migration.sql` | 67 | — | قيد القراءة |
+| `prisma/migrations/20260818011500_storefront_customer_carts_reservations_9a/migration.sql` | 115 | — | قيد القراءة |
+| `prisma/migrations/20260818020000_storefront_rate_limits_9a/migration.sql` | 10 | — | قيد القراءة |
+| `prisma/migrations/20260824154500_phase14_staff_permissions_navigation/migration.sql` | 120 | — | قيد القراءة |
+| `prisma/migrations/20260824160000_phase14_staff_order_actor/migration.sql` | 13 | — | قيد القراءة |
+| `prisma/migrations/20260825120000_phase15_notification_outbox/migration.sql` | 36 | — | قيد القراءة |
+| `prisma/migrations/20260825150000_phase16_plans_entitlements/migration.sql` | 82 | — | قيد القراءة |
+| `prisma/migrations/20260825190000_phase17_finance_domains_registration/migration.sql` | 79 | — | قيد القراءة |
+| `prisma/migrations/20260826120000_phase20a_product_variants/migration.sql` | 138 | — | قيد القراءة |
+| `prisma/migrations/20260826150000_category_hierarchy/migration.sql` | 77 | — | قيد القراءة |
+| `prisma/migrations/20260826180000_plans_management_upgrade_requests/migration.sql` | 25 | — | قيد القراءة |
+| `prisma/migrations/20260826213000_phase20b1_coupons_prescriptions/migration.sql` | 124 | — | قيد القراءة |
+| `prisma/migrations/20260826233000_phase20b2_abandoned_carts/migration.sql` | 12 | — | قيد القراءة |
+| `prisma/migrations/20260827090000_phase20b3_marketing_pixels/migration.sql` | 16 | — | قيد القراءة |
+| `prisma/migrations/20260827120000_md1_merchant_delight/migration.sql` | 85 | — | قيد القراءة |
+| `prisma/migrations/20260827130000_cd1_customer_delight/migration.sql` | 15 | — | قيد القراءة |
+| `prisma/migrations/20260827160000_keyset_pagination_indexes/migration.sql` | 19 | — | قيد القراءة |
+| `prisma/migrations/20260827170000_plan_recommendation_flag/migration.sql` | 21 | — | قيد القراءة |
+| `prisma/migrations/20260827190000_md1_search_and_tag_indexes/migration.sql` | 45 | — | قيد القراءة |
+| `prisma/migrations/20260827200000_pg3_messaging_compliance/migration.sql` | 89 | — | قيد القراءة |
+| `prisma/migrations/20260827210000_pg3_review_fixes/migration.sql` | 27 | — | قيد القراءة |
+| `prisma/migrations/20260828090000_pg2a_inventory_movement_rescue/migration.sql` | 119 | — | قيد القراءة |
+| `prisma/migrations/20260828090100_pg2b_store_audit_events/migration.sql` | 56 | — | قيد القراءة |
+| `prisma/migrations/20260828090200_pg2c_soft_delete_trash/migration.sql` | 152 | — | قيد القراءة |
+| `prisma/migrations/20260828090300_pg2d_trash_permissions/migration.sql` | 32 | — | قيد القراءة |
+| `prisma/migrations/20260829090000_p27_12_merchant_identity_contact/migration.sql` | 64 | — | قيد القراءة |
+| `prisma/migrations/20260830090000_pg5_customer_order_note/migration.sql` | 19 | — | قيد القراءة |
+| `prisma/migrations/20260830100000_pg8_merchant_onboarding/migration.sql` | 31 | — | قيد القراءة |
+| `prisma/migrations/20260830110000_md6_store_verification/migration.sql` | 45 | — | قيد القراءة |
+| `prisma/migrations/20260830110100_md6_audit_verification_events/migration.sql` | 24 | — | قيد القراءة |
+| `prisma/migrations/20260830120000_md3_smart_messages/migration.sql` | 31 | — | قيد القراءة |
+| `prisma/migrations/20260830130000_cd2_reviews_wishlist/migration.sql` | 138 | — | قيد القراءة |
+| `prisma/migrations/20260830140000_cd3_return_requests/migration.sql` | 85 | — | قيد القراءة |
+| `prisma/migrations/20260830150000_cd5_loyalty_points/migration.sql` | 111 | — | قيد القراءة |
+| `prisma/migrations/20260831090000_phase19_session_devices/migration.sql` | 47 | — | قيد القراءة |
+| `prisma/migrations/20260831100000_phase19_owner_totp/migration.sql` | 61 | — | قيد القراءة |
+| `prisma/migrations/20260831200000_pos_foundation/migration.sql` | 174 | — | قيد القراءة |
+| `prisma/migrations/20260901200000_wa1_manual_whatsapp/migration.sql` | 31 | — | قيد القراءة |
+| `prisma/migrations/20260902090000_ri1_return_inspection/migration.sql` | 42 | — | قيد القراءة |
+| `prisma/migrations/20260902200000_pos_offline_sold_at/migration.sql` | 32 | — | قيد القراءة |
+| `prisma/migrations/20260903090000_phase19b_platform_staff/migration.sql` | 169 | — | قيد القراءة |
+| `prisma/migrations/20260903120000_ps1_removed_staff_email_release/migration.sql` | 62 | — | قيد القراءة |
+| `prisma/migrations/20260904090000_pg6_arabic_search/migration.sql` | 260 | — | قيد القراءة |
+| `prisma/migrations/20260904100000_d46_reservation_expiry/migration.sql` | 89 | — | قيد القراءة |
+| `prisma/migrations/20260904140000_phase19d_secrets_at_rest/migration.sql` | 63 | — | قيد القراءة |
+| `prisma/migrations/20260904140000_rt_money_ledger_loyalty/migration.sql` | 42 | — | قيد القراءة |
+| `prisma/migrations/20260904141000_rt_money_loyalty_rate_solvency/migration.sql` | 23 | — | قيد القراءة |
+| `prisma/migrations/20260904142000_rt_money_settlement_no_overlap/migration.sql` | 43 | — | قيد القراءة |
+| `prisma/migrations/20260904200000_pc1_platform_contact_settings/migration.sql` | 40 | — | قيد القراءة |
+| `prisma/migrations/20260904210000_loy1_loyalty_value_at_earn/migration.sql` | 94 | — | قيد القراءة |
+| `prisma/migrations/20260905090000_rt_reserved_store_slugs/migration.sql` | 90 | — | قيد القراءة |
+| `prisma/migrations/20260905100000_rt_operational_message_caps/migration.sql` | 35 | — | قيد القراءة |
+| `prisma/migrations/20260905110000_rt_abandoned_cart_notified_stamp/migration.sql` | 41 | — | قيد القراءة |
+| `prisma/migrations/20260905120000_pr1_password_recovery/migration.sql` | 150 | — | قيد القراءة |
+| `prisma/migrations/20260905140000_perf_keyset_indexes/migration.sql` | 162 | — | قيد القراءة |
+| `prisma/migrations/20260908120000_q176_inventory_movements_keyset/migration.sql` | 7 | — | قيد القراءة |
+| `prisma/migrations/20260908130000_q177_return_inspections_keyset/migration.sql` | 4 | — | قيد القراءة |
+| `prisma/migrations/20260908140000_q179_customer_block_audit/migration.sql` | 15 | — | قيد القراءة |
+| `prisma/migrations/20260908150000_q182_complaints_webhook/migration.sql` | 8 | — | قيد القراءة |
+| `prisma/migrations/20260909100000_q185_outbox_dedupe_no_store/migration.sql` | 25 | — | قيد القراءة |
+| `prisma/migrations/20260909110000_q186_trial_ending_reminder/migration.sql` | 37 | — | قيد القراءة |
+| `prisma/migrations/20260909130000_q188_platform_health_alerts/migration.sql` | 24 | — | قيد القراءة |
+| `prisma/migrations/20260910120000_q198_store_banners/migration.sql` | 43 | — | قيد القراءة |
+| `prisma/migrations/20260910150000_q199_storefront_identity/migration.sql` | 79 | — | قيد القراءة |
+| `prisma/migrations/20260910160000_q201_guest_checkout/migration.sql` | 23 | — | قيد القراءة |
+| `prisma/migrations/20260910170000_q209_payment_method_switches/migration.sql` | 36 | — | قيد القراءة |
+| `prisma/migrations/20260910180000_q202_store_traffic/migration.sql` | 38 | — | قيد القراءة |
+| `prisma/migrations/20260910190000_q210_banner_placement/migration.sql` | 29 | — | قيد القراءة |
+| `prisma/migrations/20260910200000_q211_store_pages_and_socials/migration.sql` | 37 | — | قيد القراءة |
+| `prisma/migrations/20260910210000_q218_provisioner_password/migration.sql` | 26 | — | قيد القراءة |
+| `prisma/migrations/20260910220000_q225_merchant_suspension/migration.sql` | 23 | — | قيد القراءة |
+| `prisma/migrations/20260910230000_q227_staff_email_release/migration.sql` | 86 | — | قيد القراءة |
+| `prisma/migrations/20260911140000_q233_settlement_contiguity/migration.sql` | 87 | — | قيد القراءة |
+| `prisma/migrations/20260913120000_q238_product_image_variants/migration.sql` | 21 | — | قيد القراءة |
+| `prisma/migrations/20260914090000_q242_keyset_cursor_precision/migration.sql` | 56 | — | قيد القراءة |
+| `prisma/migrations/20260914150000_q244_customers_manage_permission/migration.sql` | 31 | — | قيد القراءة |
+| `prisma/migrations/20260914180000_q246_delivery_and_cod_cash/migration.sql` | 51 | — | قيد القراءة |
+| `prisma/migrations/20260915120000_q249_services_and_availability/migration.sql` | 236 | — | قيد القراءة |
+| `prisma/migrations/20260916090000_q250_maintenance_and_incidents/migration.sql` | 146 | — | قيد القراءة |
+| `prisma/migrations/20260916150000_q251_config_hierarchy/migration.sql` | 52 | — | قيد القراءة |
+| `prisma/migrations/20261120120000_rv1_staff_provisioned_password/migration.sql` | 19 | — | قيد القراءة |
+| `prisma/migrations/20261120130000_rv2_settlement_net_payout/migration.sql` | 18 | — | قيد القراءة |
+| `prisma/migrations/20261120140000_p30a_plan_versions/migration.sql` | 96 | — | قيد القراءة |
+| `prisma/migrations/20261121090000_m0_market_foundation/migration.sql` | 93 | — | قيد القراءة |
+| `prisma/migrations/20261121100000_m1_market_stores/migration.sql` | 61 | — | قيد القراءة |
+| `prisma/migrations/20261121110000_m2_market_catalog/migration.sql` | 133 | — | قيد القراءة |
+| `prisma/migrations/20261121120000_m3_market_home/migration.sql` | 117 | — | قيد القراءة |
+| `prisma/migrations/20261121130000_m4_shoppers/migration.sql` | 98 | — | قيد القراءة |
+| `prisma/migrations/20261121140000_m5_market_cart/migration.sql` | 61 | — | قيد القراءة |
+| `prisma/migrations/20261121150000_m6_after_sales/migration.sql` | 58 | — | قيد القراءة |
+| `prisma/migrations/20261121160000_m7_market_help/migration.sql` | 123 | — | قيد القراءة |
+| `prisma/migrations/20261121170000_m7_support_tickets/migration.sql` | 60 | — | قيد القراءة |
+| `prisma/migrations/20261121180000_m8_campaigns/migration.sql` | 87 | — | قيد القراءة |
+| `prisma/migrations/20261121190000_m8_platform_rewards/migration.sql` | 87 | — | قيد القراءة |
+| `prisma/migrations/20261121200000_m9_prize_wheel/migration.sql` | 101 | — | قيد القراءة |
+| `prisma/migrations/20261121210000_m10_reels/migration.sql` | 53 | — | قيد القراءة |
+| `prisma/migrations/20261121220000_m11_store_map/migration.sql` | 10 | — | قيد القراءة |
+| `prisma/migrations/20261121230000_m12_image_search/migration.sql` | 25 | — | قيد القراءة |
+| `prisma/migrations/20261122090000_m13_online_payments/migration.sql` | 66 | — | قيد القراءة |
+| `prisma/migrations/20261122100000_m13_partner_app/migration.sql` | 58 | — | قيد القراءة |
+| `prisma/migrations/20261123090000_maintenance_cancelled_notice/migration.sql` | 17 | — | قيد القراءة |
+| `prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql` | 22 | — | قيد القراءة |
+
+## النتائج
+
+### ق-١ — مفاتيح أجنبية بلا فهرس تبحث فيها حذوفات حقيقيّة
+
+يفهرس Postgres الطرف المُشار إليه من المفتاح فقط. حذف الأب يبحث في الأبناء بأعمدة المفتاح — ليتتالى الحذف أو يُفرَّغ أو يُرفض — وبلا فهرس يبدأ بها يمسح الجدول كلّه، مرّة لكلّ صفّ محذوف. التطبيق يحذف حذفاً حقيقيّاً من أربعة جداول: المنتجات والأصناف (تفريغ سلّة المحذوفات)، والصور، وصفوف الإشعارات (مهمّة الاحتفاظ). أحد عشر مفتاحاً إليها بلا فهرس.
+
+- القياس: `inventory_movements` بـ٣٠٠ ألف صفّ: ٢٫٣ ملّي ثانية لكلّ منتج محذوف، ٠٫٠٤ مع الفهرس. `inventory_reservations` بـ٣٠٠ ألف: ٢٢٫٩ ← ٠٫٠٦، وكلفة الكتابة ~٣ ميكروثانية للصفّ (هذا الجدول رُفض فهرسه من قبل لكلفة الكتابة؛ دُوِّن القياس في المخطّط).
+- الإصلاح: الهجرة `20261128090000_fk_lookup_indexes` و`@@index` مطابقة في المخطّط.
+- الاختبار: `fk-index.integration.mjs` (`pnpm fk:index`) — فشل بـ١١ مفتاحاً قبل الهجرة، ونجح بعدها.
diff --git a/package.json b/package.json
index 79a6ebb..be469b1 100644
--- a/package.json
+++ b/package.json
@@ -99,2 +99,3 @@
     "retention:test": "tsx phase1-backend/tests/retention.integration.mjs",
+    "fk:index": "tsx phase1-backend/tests/fk-index.integration.mjs",
     "ps1:test": "tsx phase1-backend/tests/ps1.platform-staff.integration.mjs",
diff --git a/phase1-backend/tests/fk-index.integration.mjs b/phase1-backend/tests/fk-index.integration.mjs
new file mode 100644
index 0000000..ecfcc8b
--- /dev/null
+++ b/phase1-backend/tests/fk-index.integration.mjs
@@ -0,0 +1,52 @@
+/**
+ * Review batch 11 — every foreign key that points at a table the app HARD-deletes from has an
+ * index starting with its columns.
+ *
+ * Postgres indexes the referenced side of a foreign key, never the referencing side. Deleting a
+ * parent row makes it look the children up by the key's columns (to cascade, null or refuse):
+ * with no index starting with them, every deleted row is a full scan of the child table. The app
+ * hard-deletes in two places — the trash purge (products, categories) and the retention job
+ * (old notification rows) — and a product's children are the big tables: its inventory
+ * movements, its images, its notifications, the carts and wishlists that hold it.
+ *
+ * An index whose FIRST columns are the key's, in any order, serves the lookup — and so does one
+ * led by a single key column that picks out a few rows (a product id); one led by `store_id`
+ * alone does not, a store has thousands. The tables below are the parents the code deletes
+ * from; a new hard delete adds its table here.
+ */
+import assert from "node:assert/strict";
+
+const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
+assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
+const { prisma } = await import("../src/db/prisma.ts");
+
+const HARD_DELETED = ["products", "product_categories", "product_images", "notification_outbox"];
+
+const rows = await prisma.$queryRaw`
+  SELECT c.conname, c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
+         ARRAY(SELECT a.attname::text FROM unnest(c.conkey) k
+                 JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k) AS columns,
+         EXISTS (
+           SELECT 1 FROM pg_index i
+            WHERE i.indrelid = c.conrelid
+              AND (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] @> c.conkey
+              AND (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] <@ c.conkey
+         ) OR EXISTS (
+           -- or led by one key column that picks out a few rows: a product id, not the store
+           SELECT 1 FROM pg_index i
+             JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
+            WHERE i.indrelid = c.conrelid AND i.indkey[0] = ANY(c.conkey)
+              AND a.attname <> 'store_id'
+         ) AS indexed
+    FROM pg_constraint c
+   WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
+     AND c.confrelid::regclass::text = ANY(${HARD_DELETED})
+   ORDER BY 2, 1`;
+const missing = rows
+  .filter((row) => !row.indexed)
+  .map((row) => `${row.child} (${row.columns.join(", ")}) → ${row.parent}`);
+assert.ok(rows.length > 10, `the catalog lists the keys (found ${rows.length})`);
+assert.deepEqual(missing, [], `Deleting a parent scans these children:\n  ${missing.join("\n  ")}`);
+
+console.log(JSON.stringify({ suite: "fk-index", status: "passed", keys: rows.length }));
+await prisma.$disconnect();
diff --git a/prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql b/prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql
new file mode 100644
index 0000000..e9fdf17
--- /dev/null
+++ b/prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql
@@ -0,0 +1,23 @@
+-- Review batch 11: an index for every foreign key that points at a table the app HARD-deletes
+-- from (the trash purge: products, categories; images; the retention job: notification rows).
+--
+-- Postgres indexes the referenced side of a key, never the referencing side. Deleting a parent
+-- makes it look the children up by the key's columns — to cascade, null or refuse — and with
+-- no index starting with them that is a full scan of the child, once per deleted row. Measured
+-- on inventory_movements with 300,000 rows: 2.3 ms per deleted product, 0.04 ms with the index,
+-- and the first grows with the table. The purge deletes products in batches, and each touches
+-- all of the tables below.
+--
+-- Guarded by phase1-backend/tests/fk-index.integration.mjs.
+
+CREATE INDEX IF NOT EXISTS cart_items_store_product_idx ON cart_items (store_id, product_id);
+CREATE INDEX IF NOT EXISTS inventory_movements_product_idx ON inventory_movements (product_id);
+CREATE INDEX IF NOT EXISTS inventory_reservations_store_product_idx ON inventory_reservations (store_id, product_id);
+CREATE INDEX IF NOT EXISTS market_deals_store_product_idx ON market_deals (store_id, product_id);
+CREATE INDEX IF NOT EXISTS market_reels_store_product_idx ON market_reels (store_id, product_id);
+CREATE INDEX IF NOT EXISTS notification_complaints_outbox_idx ON notification_complaints (outbox_id);
+CREATE INDEX IF NOT EXISTS notification_outbox_product_idx ON notification_outbox (product_id);
+CREATE INDEX IF NOT EXISTS product_image_embeddings_image_idx ON product_image_embeddings (image_id);
+CREATE INDEX IF NOT EXISTS product_images_product_idx ON product_images (product_id);
+CREATE INDEX IF NOT EXISTS products_category_idx ON products (category_id);
+CREATE INDEX IF NOT EXISTS wishlist_items_store_product_idx ON wishlist_items (store_id, product_id);
diff --git a/prisma/schema.prisma b/prisma/schema.prisma
index f0d51b0..96a0f0d 100644
--- a/prisma/schema.prisma
+++ b/prisma/schema.prisma
@@ -636,2 +636,3 @@ model Product {
   // already applies to products_store_low_stock_idx.
+  @@index([categoryId], map: "products_category_idx")
   @@map("products")
@@ -744,2 +745,3 @@ model ProductImage {
   @@index([storeId, productId, sortOrder])
+  @@index([productId], map: "product_images_product_idx")
   @@map("product_images")
@@ -775,2 +777,3 @@ model InventoryMovement {
   @@index([variantId], map: "inventory_movements_variant_idx")
+  @@index([productId], map: "inventory_movements_product_idx")
   @@map("inventory_movements")
@@ -993,2 +996,3 @@ model CartItem {
   @@index([variantId], map: "cart_items_variant_idx")
+  @@index([storeId, productId], map: "cart_items_store_product_idx")
   @@map("cart_items")
@@ -1085,2 +1089,10 @@ model InventoryReservation {
   /// plan — the way every index in this file earned its place.
+  ///
+  /// Review batch 11 measured it: the trash purge HARD-deletes products, and the
+  /// key `(store_id, product_id) → products` makes Postgres look this table up for
+  /// every one. At 300,000 rows that lookup was 22.9 ms (a bitmap over the store's
+  /// whole order index), 0.06 ms with `(store_id, product_id)`; a purge batch of a
+  /// thousand products went from ~23 s under lock to milliseconds. The write cost,
+  /// measured the same way: ~3 µs a row (300k inserts 4.5 s → 5.3 s). Taken —
+  /// without `status`, which the delete's lookup does not filter on.
   @@index([storeId, orderId, status])
@@ -1091,2 +1103,3 @@ model InventoryReservation {
   @@index([storeId, inspectedAt, id], map: "inventory_reservations_store_inspected_id_idx")
+  @@index([storeId, productId], map: "inventory_reservations_store_product_idx")
   @@map("inventory_reservations")
@@ -1327,2 +1340,3 @@ model NotificationOutbox {
   @@index([storeId, recipient, sentAt], map: "notification_outbox_store_recipient_sent_idx")
+  @@index([productId], map: "notification_outbox_product_idx")
   @@map("notification_outbox")
@@ -1412,2 +1426,3 @@ model NotificationComplaint {
   @@index([reportedAt(sort: Desc), id(sort: Desc)], map: "notification_complaints_reported_id_idx")
+  @@index([outboxId], map: "notification_complaints_outbox_idx")
   @@map("notification_complaints")
@@ -1727,2 +1742,3 @@ model WishlistItem {
   @@index([storeId, customerId, createdAt(sort: Desc), id(sort: Desc)], map: "wishlist_items_customer_created_id_idx")
+  @@index([storeId, productId], map: "wishlist_items_store_product_idx")
   @@map("wishlist_items")
@@ -2729,2 +2745,3 @@ model MarketDeal {
   @@index([storeId, createdAt(sort: Desc), id(sort: Desc)], map: "market_deals_store_idx")
+  @@index([storeId, productId], map: "market_deals_store_product_idx")
   @@map("market_deals")
@@ -2936,2 +2953,3 @@ model MarketReel {
   @@index([status, createdAt, id], map: "market_reels_queue_idx")
+  @@index([storeId, productId], map: "market_reels_store_product_idx")
   @@map("market_reels")
@@ -2975,2 +2993,3 @@ model ProductImageEmbedding {
   @@index([storeId], map: "product_image_embeddings_store_idx")
+  @@index([imageId], map: "product_image_embeddings_image_idx")
   @@map("product_image_embeddings")
```

</details>

## cf2461c — fix(db): a row of one store never points at another store's row

التاريخ: 2026-11-28

> A foreign key from a tenant table to another store-owned table checks that
> the parent exists, not that it is the same store's. Five keys had a guard
> trigger; fifteen had none, the ledger's among them. Tried before the fix and
> accepted: an inventory movement naming another store's variant, a
> notification naming another store's order, and a ledger line of one store
> naming another store's order (INSERT 0 1).
> One function, codiq_guard_store_match(parent, column), on the pattern of the
> older guards, and a BEFORE trigger for each of the fifteen keys. No existing
> row disagrees; the triggers bind new writes only.
> fk-store.integration.mjs (pnpm fk:store, in CI) asks the catalog that every
> such key is closed, the data that no row disagrees, and tries copies pointing
> at another store's parent plus a fixed ledger probe. It failed with the
> fifteen keys before the migration, passes after.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 791–793 |
| `docs/PROJECT_STATE.md` | عُدّل | 1 | 1 | 39 ← 39 |
| `docs/review/batch-11-database.md` | عُدّل | 9 | 0 | — ← 126–134 |
| `package.json` | عُدّل | 1 | 0 | — ← 101 |
| `phase1-backend/tests/fk-store.integration.mjs` | أُضيف | 137 | 0 | — ← 1–137 |
| `prisma/migrations/20261128100000_store_match_guards/migration.sql` | أُضيف | 99 | 0 | — ← 1–99 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index ca0bc81..db104ef 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -790,2 +790,5 @@ jobs:
 
+      - name: "Integration — review batch 11: no row points at another store's row"
+        run: pnpm fk:store
+
       - name: "Integration — 19-ب (ق-143) platform staff: identity, permissions, audit"
diff --git a/docs/PROJECT_STATE.md b/docs/PROJECT_STATE.md
index 17d963b..760efc6 100644
--- a/docs/PROJECT_STATE.md
+++ b/docs/PROJECT_STATE.md
@@ -38,3 +38,3 @@
 |---|---|
-| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٦ هجرة** في المستودع حتى `20261128090000_fk_lookup_indexes` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
+| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٧ هجرة** في المستودع حتى `20261128100000_store_match_guards` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
 | الهويات | **خمس هويات جلسات منفصلة**: `platform_owner` · `platform_staff` · `merchant` · `staff` · `customer` — وكل تبديل هوية يسقط إلى الزبون بصمت |
diff --git a/docs/review/batch-11-database.md b/docs/review/batch-11-database.md
index b326dd7..43a3ecb 100644
--- a/docs/review/batch-11-database.md
+++ b/docs/review/batch-11-database.md
@@ -125 +125,10 @@
 - الاختبار: `fk-index.integration.mjs` (`pnpm fk:index`) — فشل بـ١١ مفتاحاً قبل الهجرة، ونجح بعدها.
+### ق-٢ — مفتاح أجنبي يقبل صفّاً من متجر آخر
+
+المفتاح من جدول متجر إلى جدول متجر آخر يتحقّق من أنّ الأب موجود، لا أنّه من المتجر نفسه: `ledger_entries.order_id` كان يقبل أيّ طلب. خمسة مفاتيح لها حارس (مُشغِّل)، وخمسة عشر بلا حارس — منها القيد الماليّ، والدفع، ورموز الدفع، والإشعارات، وتضمينات الصور.
+
+- جُرِّب قبل الإصلاح: حركة مخزون تسمّي متغيّراً من متجر آخر قُبلت، وإشعار يسمّي طلب متجر آخر قُبل، وقيد ماليّ لمتجر يسمّي طلب متجر آخر قُبل (`INSERT 0 1`).
+- البيانات الموجودة: لا صفّ يخالف متجر أبيه.
+- الإصلاح: الهجرة `20261128100000_store_match_guards` — دالّة واحدة `codiq_guard_store_match(parent, column)` على نمط الحرّاس القديمة، ومُشغِّل لكلّ مفتاح من الخمسة عشر. لا يمسّ الصفوف القديمة، فلا يعطّل النشر.
+- الاختبار: `fk-store.integration.mjs` (`pnpm fk:store`) — يسأل الكتالوج أنّ كلّ مفتاح مغلق، والبيانات أنّ لا صفّ يخالف، ويجرّب نسخة صفّ تسمّي أباً من متجر آخر، ومجسّاً للقيد الماليّ. فشل بخمسة عشر مفتاحاً قبل الهجرة، ونجح بعدها.
+
diff --git a/package.json b/package.json
index be469b1..c19f911 100644
--- a/package.json
+++ b/package.json
@@ -100,2 +100,3 @@
     "fk:index": "tsx phase1-backend/tests/fk-index.integration.mjs",
+    "fk:store": "tsx phase1-backend/tests/fk-store.integration.mjs",
     "ps1:test": "tsx phase1-backend/tests/ps1.platform-staff.integration.mjs",
diff --git a/phase1-backend/tests/fk-store.integration.mjs b/phase1-backend/tests/fk-store.integration.mjs
new file mode 100644
index 0000000..477457c
--- /dev/null
+++ b/phase1-backend/tests/fk-store.integration.mjs
@@ -0,0 +1,137 @@
+/**
+ * Review batch 11 — a row of one store never points at another store's row.
+ *
+ * Every tenant table carries `store_id`. A foreign key from one of them to another store-owned
+ * table is only half a tenant check: `ledger_entries.order_id → store_orders(id)` accepts ANY
+ * order, so a ledger line of store A could name an order of store B and the database would
+ * say yes. The schema closes this two ways, and this test asks the catalog that every such key
+ * is closed by one of them:
+ *   - the key includes `store_id` (`(product_id, store_id) → products(id, store_id)`), or
+ *   - a BEFORE trigger on the child compares the parent's store with the row's
+ *     (`codiq_guard_store_match(parent, column)`, or one of the five older guards below).
+ *
+ * Then it tries: for every such key with a row to copy, it inserts a copy of that row pointing
+ * at a parent of ANOTHER store and expects the refusal (the guard fires before any unique
+ * check, so the copy needs no fresh ids). And it asks the data: no existing row disagrees with
+ * its parent's store.
+ */
+import assert from "node:assert/strict";
+import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";
+
+assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
+const { prisma } = await import("../src/db/prisma.ts");
+
+/** The guards written before the generic one, by the child column each one checks. */
+const OLDER_GUARDS = new Map([
+  ["products.category_id", "products_guard_category_store"],
+  ["product_images.product_id", "product_images_guard_store"],
+  ["inventory_movements.product_id", "inventory_movements_guard_store"],
+  ["product_variants.product_id", "product_variants_guard_store"],
+  ["order_status_events.order_id", "order_status_events_guard_store"],
+]);
+
+const keys = await prisma.$queryRaw`
+  SELECT c.conname, c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent,
+         a.attname::text AS column,
+         ARRAY(SELECT t.tgname::text FROM pg_trigger t WHERE t.tgrelid = c.conrelid
+                 AND NOT t.tgisinternal) AS triggers,
+         ARRAY(SELECT encode(t.tgargs, 'escape') FROM pg_trigger t JOIN pg_proc p
+                 ON p.oid = t.tgfoid WHERE t.tgrelid = c.conrelid
+                AND p.proname = 'codiq_guard_store_match') AS generic
+    FROM pg_constraint c
+    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
+   WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
+     AND array_length(c.conkey, 1) = 1
+     AND EXISTS (SELECT 1 FROM pg_attribute s WHERE s.attrelid = c.conrelid
+                   AND s.attname = 'store_id' AND NOT s.attisdropped)
+     AND EXISTS (SELECT 1 FROM pg_attribute s WHERE s.attrelid = c.confrelid
+                   AND s.attname = 'store_id' AND NOT s.attisdropped)
+   ORDER BY 2, 4`;
+assert.ok(keys.length > 10, `the catalog lists the single-column keys (found ${keys.length})`);
+
+// 1. every key is closed
+const open = keys.filter((key) => {
+  const older = OLDER_GUARDS.get(`${key.child}.${key.column}`);
+  if (older) return !key.triggers.includes(older);
+  // tgargs is NUL-separated: "parent\000column\000"
+  return !key.generic.some((args) => args === `${key.parent}\\000${key.column}\\000`);
+});
+const named = (key) => `${key.child}.${key.column} → ${key.parent}`;
+assert.deepEqual(
+  open.map(named),
+  [],
+  `Keys that accept another store's row:\n  ${open.map(named).join("\n  ")}`
+);
+
+// 2. the existing rows agree with their parents
+const disagreeing = [];
+for (const key of keys) {
+  const [row] = await prisma.$queryRawUnsafe(
+    `SELECT count(*)::int AS n FROM "${key.child}" c
+       JOIN "${key.parent}" p ON p.id = c."${key.column}"
+      WHERE c.store_id IS NOT NULL AND p.store_id IS NOT NULL AND c.store_id <> p.store_id`
+  );
+  if (row.n > 0) disagreeing.push(`${named(key)}: ${row.n} rows`);
+}
+assert.deepEqual(
+  disagreeing,
+  [],
+  `Rows naming another store's parent:\n  ${disagreeing.join("\n  ")}`
+);
+
+// 3. a copy pointing at another store's parent is refused
+const ROLLBACK = new Error("rollback");
+const refused = [];
+const accepted = [];
+const inconclusive = [];
+for (const key of keys) {
+  const columns = await prisma.$queryRaw`
+    SELECT attname::text AS name FROM pg_attribute
+     WHERE attrelid = ${key.child}::regclass AND attnum > 0 AND NOT attisdropped
+       AND attgenerated = '' ORDER BY attnum`;
+  const value = (name) => {
+    if (name === key.column) return "o.id";
+    return name === "id" ? "gen_random_uuid()" : `r."${name}"`;
+  };
+  const sql = `INSERT INTO "${key.child}" (${columns.map((c) => `"${c.name}"`).join(", ")})
+    SELECT ${columns.map((c) => value(c.name)).join(", ")} FROM "${key.child}" r
+      JOIN LATERAL (SELECT id FROM "${key.parent}" o
+                     WHERE o.store_id <> r.store_id LIMIT 1) o ON true
+     WHERE r."${key.column}" IS NOT NULL AND r.store_id IS NOT NULL LIMIT 1`;
+  try {
+    await prisma.$transaction(async (tx) => {
+      if ((await tx.$executeRawUnsafe(sql)) > 0) accepted.push(named(key));
+      throw ROLLBACK; // never keep the copy, nor an empty transaction
+    });
+  } catch (error) {
+    if (error === ROLLBACK) continue; // accepted, or no row to copy
+    // A unique or check constraint refusing the copy proves nothing either way.
+    if (/CODIQ_[A-Z_]*STORE_MISMATCH/.test(String(error.message))) refused.push(named(key));
+    else inconclusive.push(`${named(key)}: ${String(error.message).split("\n").at(-1)}`);
+  }
+}
+// The money key gets a probe of its own, so it never depends on a ledger row to copy: a line
+// for one store that names another store's order.
+const ledgerProbe = `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd,
+    delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
+  SELECT s.id, o.id, 'order_completed', 0, 0, 0, 0, 'probe'
+    FROM store_orders o JOIN stores s ON s.id <> o.store_id LIMIT 1`;
+await assert.rejects(
+  prisma.$transaction(async (tx) => {
+    assert.equal(await tx.$executeRawUnsafe(ledgerProbe), 1, "two stores and an order to probe");
+    throw ROLLBACK;
+  }),
+  /CODIQ_STORE_MISMATCH/,
+  "a ledger line naming another store's order is refused"
+);
+assert.deepEqual(
+  accepted,
+  [],
+  `Accepted a row naming another store's parent:\n  ${accepted.join("\n  ")}`
+);
+assert.ok(refused.length >= 4, `the refusal was tried on a few keys (${refused.join(", ")})`);
+
+console.log(
+  JSON.stringify({ suite: "fk-store", status: "passed", keys: keys.length, refused, inconclusive })
+);
+await prisma.$disconnect();
diff --git a/prisma/migrations/20261128100000_store_match_guards/migration.sql b/prisma/migrations/20261128100000_store_match_guards/migration.sql
new file mode 100644
index 0000000..e12756d
--- /dev/null
+++ b/prisma/migrations/20261128100000_store_match_guards/migration.sql
@@ -0,0 +1,99 @@
+-- Review batch 11: a row of one store never points at another store's row.
+--
+-- A foreign key from a tenant table to another store-owned table checks that the parent EXISTS,
+-- not that it is the same store's: `ledger_entries.order_id -> store_orders(id)` took any order.
+-- Five keys already had a guard trigger (products -> category, images, inventory movements and
+-- variants -> product, order events -> order); these fifteen had none. Tried before this
+-- migration: an inventory movement naming another store's variant, and a notification naming
+-- another store's order, were both accepted.
+--
+-- One function, told the parent table and the column by the trigger's arguments, the pattern
+-- of the older guards: a BEFORE trigger, so it runs before the key and any unique check. A row
+-- without a store (a platform notification) or without the reference claims nothing.
+--
+-- No existing row disagrees (checked by the test against the test database); the triggers bind
+-- new writes only, so a production row that disagreed would not block the deploy.
+--
+-- Guarded by phase1-backend/tests/fk-store.integration.mjs.
+
+CREATE OR REPLACE FUNCTION codiq_guard_store_match() RETURNS trigger
+LANGUAGE plpgsql AS $$
+DECLARE
+  parent_table text := TG_ARGV[0];
+  child_column text := TG_ARGV[1];
+  reference uuid := (to_jsonb(NEW) ->> child_column)::uuid;
+  parent_store uuid;
+BEGIN
+  IF reference IS NULL OR NEW.store_id IS NULL THEN
+    RETURN NEW;
+  END IF;
+  EXECUTE format('SELECT store_id FROM %I WHERE id = $1', parent_table)
+    INTO parent_store USING reference;
+  IF parent_store IS NOT NULL AND parent_store <> NEW.store_id THEN
+    RAISE EXCEPTION 'CODIQ_STORE_MISMATCH: %.% names a % row of another store',
+      TG_TABLE_NAME, child_column, parent_table
+      USING ERRCODE = '23514';
+  END IF;
+  RETURN NEW;
+END;
+$$;
+
+CREATE TRIGGER checkout_tokens_order_store_match
+  BEFORE INSERT OR UPDATE OF store_id, order_id ON checkout_tokens
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');
+
+CREATE TRIGGER coupons_deleted_event_store_match
+  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON coupons
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');
+
+CREATE TRIGGER inventory_movements_variant_store_match
+  BEFORE INSERT OR UPDATE OF store_id, variant_id ON inventory_movements
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('product_variants', 'variant_id');
+
+CREATE TRIGGER ledger_entries_order_store_match
+  BEFORE INSERT OR UPDATE OF store_id, order_id ON ledger_entries
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');
+
+CREATE TRIGGER market_payments_order_store_match
+  BEFORE INSERT OR UPDATE OF store_id, order_id ON market_payments
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');
+
+CREATE TRIGGER notification_complaints_outbox_store_match
+  BEFORE INSERT OR UPDATE OF store_id, outbox_id ON notification_complaints
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('notification_outbox', 'outbox_id');
+
+CREATE TRIGGER notification_outbox_cart_store_match
+  BEFORE INSERT OR UPDATE OF store_id, cart_id ON notification_outbox
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('shopping_carts', 'cart_id');
+
+CREATE TRIGGER notification_outbox_order_store_match
+  BEFORE INSERT OR UPDATE OF store_id, order_id ON notification_outbox
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_orders', 'order_id');
+
+CREATE TRIGGER notification_outbox_product_store_match
+  BEFORE INSERT OR UPDATE OF store_id, product_id ON notification_outbox
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('products', 'product_id');
+
+CREATE TRIGGER product_categories_deleted_event_store_match
+  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON product_categories
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');
+
+CREATE TRIGGER product_image_embeddings_image_store_match
+  BEFORE INSERT OR UPDATE OF store_id, image_id ON product_image_embeddings
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('product_images', 'image_id');
+
+CREATE TRIGGER product_image_embeddings_product_store_match
+  BEFORE INSERT OR UPDATE OF store_id, product_id ON product_image_embeddings
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('products', 'product_id');
+
+CREATE TRIGGER product_variants_deleted_event_store_match
+  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON product_variants
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');
+
+CREATE TRIGGER products_deleted_event_store_match
+  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON products
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');
+
+CREATE TRIGGER store_staff_memberships_deleted_event_store_match
+  BEFORE INSERT OR UPDATE OF store_id, deleted_event_id ON store_staff_memberships
+  FOR EACH ROW EXECUTE FUNCTION codiq_guard_store_match('store_audit_events', 'deleted_event_id');
```

</details>

## d4b6d6a — docs(review): batch 11 log — every schema file and migration listed, with how it was read

التاريخ: 2026-11-28

> The old migrations are applied in production and cannot be edited; they were
> searched for risky statements and their result was read from the catalog,
> not line by line, and the log says so.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-11-database.md` | عُدّل | 108 | 108 | 5 ← 5، 9–115 ← 9–115 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-11-database.md b/docs/review/batch-11-database.md
index 43a3ecb..5453f66 100644
--- a/docs/review/batch-11-database.md
+++ b/docs/review/batch-11-database.md
@@ -4,3 +4,3 @@
 
-الطريقة: يُقرأ كلّ ملفّ، ثمّ يُسأل كتالوج Postgres نفسه بعد تطبيق الهجرات كلّها على قاعدة فارغة — ما يعمل فعلاً، لا ما يقوله المخطّط.
+الطريقة: يُسأل كتالوج Postgres نفسه بعد تطبيق الهجرات كلّها — ما يعمل فعلاً، لا ما يقوله المخطّط — عن كلّ مفتاح وفهرس وقيد وعمود مال، وتُقرأ نماذج المخطّط المعنيّة بكلّ نتيجة. الهجرات القديمة مطبَّقة في الإنتاج فلا تُعدَّل؛ بُحث فيها عن الأنماط الخطرة (حذف عمود أو جدول، حذف صفوف، تغيير نوع، `SET NOT NULL`) ولم تُقرأ سطراً سطراً — ما تركته يظهر في الكتالوج.
 
@@ -8,109 +8,109 @@
 |---|---|---|---|
-| `prisma/schema.prisma` | 2824 | — | قيد القراءة |
-| `prisma/migrations/20260816193500_phase1_identity_foundation/migration.sql` | 164 | — | قيد القراءة |
-| `prisma/migrations/20260816203000_merchant_store_session_boundary/migration.sql` | 27 | — | قيد القراءة |
-| `prisma/migrations/20260816211500_store_scoped_catalog_and_orders/migration.sql` | 37 | — | قيد القراءة |
-| `prisma/migrations/20260817093000_store_scoped_product_management/migration.sql` | 81 | — | قيد القراءة |
-| `prisma/migrations/20260817201500_order_lifecycle_8a/migration.sql` | 67 | — | قيد القراءة |
-| `prisma/migrations/20260818011500_storefront_customer_carts_reservations_9a/migration.sql` | 115 | — | قيد القراءة |
-| `prisma/migrations/20260818020000_storefront_rate_limits_9a/migration.sql` | 10 | — | قيد القراءة |
-| `prisma/migrations/20260824154500_phase14_staff_permissions_navigation/migration.sql` | 120 | — | قيد القراءة |
-| `prisma/migrations/20260824160000_phase14_staff_order_actor/migration.sql` | 13 | — | قيد القراءة |
-| `prisma/migrations/20260825120000_phase15_notification_outbox/migration.sql` | 36 | — | قيد القراءة |
-| `prisma/migrations/20260825150000_phase16_plans_entitlements/migration.sql` | 82 | — | قيد القراءة |
-| `prisma/migrations/20260825190000_phase17_finance_domains_registration/migration.sql` | 79 | — | قيد القراءة |
-| `prisma/migrations/20260826120000_phase20a_product_variants/migration.sql` | 138 | — | قيد القراءة |
-| `prisma/migrations/20260826150000_category_hierarchy/migration.sql` | 77 | — | قيد القراءة |
-| `prisma/migrations/20260826180000_plans_management_upgrade_requests/migration.sql` | 25 | — | قيد القراءة |
-| `prisma/migrations/20260826213000_phase20b1_coupons_prescriptions/migration.sql` | 124 | — | قيد القراءة |
-| `prisma/migrations/20260826233000_phase20b2_abandoned_carts/migration.sql` | 12 | — | قيد القراءة |
-| `prisma/migrations/20260827090000_phase20b3_marketing_pixels/migration.sql` | 16 | — | قيد القراءة |
-| `prisma/migrations/20260827120000_md1_merchant_delight/migration.sql` | 85 | — | قيد القراءة |
-| `prisma/migrations/20260827130000_cd1_customer_delight/migration.sql` | 15 | — | قيد القراءة |
-| `prisma/migrations/20260827160000_keyset_pagination_indexes/migration.sql` | 19 | — | قيد القراءة |
-| `prisma/migrations/20260827170000_plan_recommendation_flag/migration.sql` | 21 | — | قيد القراءة |
-| `prisma/migrations/20260827190000_md1_search_and_tag_indexes/migration.sql` | 45 | — | قيد القراءة |
-| `prisma/migrations/20260827200000_pg3_messaging_compliance/migration.sql` | 89 | — | قيد القراءة |
-| `prisma/migrations/20260827210000_pg3_review_fixes/migration.sql` | 27 | — | قيد القراءة |
-| `prisma/migrations/20260828090000_pg2a_inventory_movement_rescue/migration.sql` | 119 | — | قيد القراءة |
-| `prisma/migrations/20260828090100_pg2b_store_audit_events/migration.sql` | 56 | — | قيد القراءة |
-| `prisma/migrations/20260828090200_pg2c_soft_delete_trash/migration.sql` | 152 | — | قيد القراءة |
-| `prisma/migrations/20260828090300_pg2d_trash_permissions/migration.sql` | 32 | — | قيد القراءة |
-| `prisma/migrations/20260829090000_p27_12_merchant_identity_contact/migration.sql` | 64 | — | قيد القراءة |
-| `prisma/migrations/20260830090000_pg5_customer_order_note/migration.sql` | 19 | — | قيد القراءة |
-| `prisma/migrations/20260830100000_pg8_merchant_onboarding/migration.sql` | 31 | — | قيد القراءة |
-| `prisma/migrations/20260830110000_md6_store_verification/migration.sql` | 45 | — | قيد القراءة |
-| `prisma/migrations/20260830110100_md6_audit_verification_events/migration.sql` | 24 | — | قيد القراءة |
-| `prisma/migrations/20260830120000_md3_smart_messages/migration.sql` | 31 | — | قيد القراءة |
-| `prisma/migrations/20260830130000_cd2_reviews_wishlist/migration.sql` | 138 | — | قيد القراءة |
-| `prisma/migrations/20260830140000_cd3_return_requests/migration.sql` | 85 | — | قيد القراءة |
-| `prisma/migrations/20260830150000_cd5_loyalty_points/migration.sql` | 111 | — | قيد القراءة |
-| `prisma/migrations/20260831090000_phase19_session_devices/migration.sql` | 47 | — | قيد القراءة |
-| `prisma/migrations/20260831100000_phase19_owner_totp/migration.sql` | 61 | — | قيد القراءة |
-| `prisma/migrations/20260831200000_pos_foundation/migration.sql` | 174 | — | قيد القراءة |
-| `prisma/migrations/20260901200000_wa1_manual_whatsapp/migration.sql` | 31 | — | قيد القراءة |
-| `prisma/migrations/20260902090000_ri1_return_inspection/migration.sql` | 42 | — | قيد القراءة |
-| `prisma/migrations/20260902200000_pos_offline_sold_at/migration.sql` | 32 | — | قيد القراءة |
-| `prisma/migrations/20260903090000_phase19b_platform_staff/migration.sql` | 169 | — | قيد القراءة |
-| `prisma/migrations/20260903120000_ps1_removed_staff_email_release/migration.sql` | 62 | — | قيد القراءة |
-| `prisma/migrations/20260904090000_pg6_arabic_search/migration.sql` | 260 | — | قيد القراءة |
-| `prisma/migrations/20260904100000_d46_reservation_expiry/migration.sql` | 89 | — | قيد القراءة |
-| `prisma/migrations/20260904140000_phase19d_secrets_at_rest/migration.sql` | 63 | — | قيد القراءة |
-| `prisma/migrations/20260904140000_rt_money_ledger_loyalty/migration.sql` | 42 | — | قيد القراءة |
-| `prisma/migrations/20260904141000_rt_money_loyalty_rate_solvency/migration.sql` | 23 | — | قيد القراءة |
-| `prisma/migrations/20260904142000_rt_money_settlement_no_overlap/migration.sql` | 43 | — | قيد القراءة |
-| `prisma/migrations/20260904200000_pc1_platform_contact_settings/migration.sql` | 40 | — | قيد القراءة |
-| `prisma/migrations/20260904210000_loy1_loyalty_value_at_earn/migration.sql` | 94 | — | قيد القراءة |
-| `prisma/migrations/20260905090000_rt_reserved_store_slugs/migration.sql` | 90 | — | قيد القراءة |
-| `prisma/migrations/20260905100000_rt_operational_message_caps/migration.sql` | 35 | — | قيد القراءة |
-| `prisma/migrations/20260905110000_rt_abandoned_cart_notified_stamp/migration.sql` | 41 | — | قيد القراءة |
-| `prisma/migrations/20260905120000_pr1_password_recovery/migration.sql` | 150 | — | قيد القراءة |
-| `prisma/migrations/20260905140000_perf_keyset_indexes/migration.sql` | 162 | — | قيد القراءة |
-| `prisma/migrations/20260908120000_q176_inventory_movements_keyset/migration.sql` | 7 | — | قيد القراءة |
-| `prisma/migrations/20260908130000_q177_return_inspections_keyset/migration.sql` | 4 | — | قيد القراءة |
-| `prisma/migrations/20260908140000_q179_customer_block_audit/migration.sql` | 15 | — | قيد القراءة |
-| `prisma/migrations/20260908150000_q182_complaints_webhook/migration.sql` | 8 | — | قيد القراءة |
-| `prisma/migrations/20260909100000_q185_outbox_dedupe_no_store/migration.sql` | 25 | — | قيد القراءة |
-| `prisma/migrations/20260909110000_q186_trial_ending_reminder/migration.sql` | 37 | — | قيد القراءة |
-| `prisma/migrations/20260909130000_q188_platform_health_alerts/migration.sql` | 24 | — | قيد القراءة |
-| `prisma/migrations/20260910120000_q198_store_banners/migration.sql` | 43 | — | قيد القراءة |
-| `prisma/migrations/20260910150000_q199_storefront_identity/migration.sql` | 79 | — | قيد القراءة |
-| `prisma/migrations/20260910160000_q201_guest_checkout/migration.sql` | 23 | — | قيد القراءة |
-| `prisma/migrations/20260910170000_q209_payment_method_switches/migration.sql` | 36 | — | قيد القراءة |
-| `prisma/migrations/20260910180000_q202_store_traffic/migration.sql` | 38 | — | قيد القراءة |
-| `prisma/migrations/20260910190000_q210_banner_placement/migration.sql` | 29 | — | قيد القراءة |
-| `prisma/migrations/20260910200000_q211_store_pages_and_socials/migration.sql` | 37 | — | قيد القراءة |
-| `prisma/migrations/20260910210000_q218_provisioner_password/migration.sql` | 26 | — | قيد القراءة |
-| `prisma/migrations/20260910220000_q225_merchant_suspension/migration.sql` | 23 | — | قيد القراءة |
-| `prisma/migrations/20260910230000_q227_staff_email_release/migration.sql` | 86 | — | قيد القراءة |
-| `prisma/migrations/20260911140000_q233_settlement_contiguity/migration.sql` | 87 | — | قيد القراءة |
-| `prisma/migrations/20260913120000_q238_product_image_variants/migration.sql` | 21 | — | قيد القراءة |
-| `prisma/migrations/20260914090000_q242_keyset_cursor_precision/migration.sql` | 56 | — | قيد القراءة |
-| `prisma/migrations/20260914150000_q244_customers_manage_permission/migration.sql` | 31 | — | قيد القراءة |
-| `prisma/migrations/20260914180000_q246_delivery_and_cod_cash/migration.sql` | 51 | — | قيد القراءة |
-| `prisma/migrations/20260915120000_q249_services_and_availability/migration.sql` | 236 | — | قيد القراءة |
-| `prisma/migrations/20260916090000_q250_maintenance_and_incidents/migration.sql` | 146 | — | قيد القراءة |
-| `prisma/migrations/20260916150000_q251_config_hierarchy/migration.sql` | 52 | — | قيد القراءة |
-| `prisma/migrations/20261120120000_rv1_staff_provisioned_password/migration.sql` | 19 | — | قيد القراءة |
-| `prisma/migrations/20261120130000_rv2_settlement_net_payout/migration.sql` | 18 | — | قيد القراءة |
-| `prisma/migrations/20261120140000_p30a_plan_versions/migration.sql` | 96 | — | قيد القراءة |
-| `prisma/migrations/20261121090000_m0_market_foundation/migration.sql` | 93 | — | قيد القراءة |
-| `prisma/migrations/20261121100000_m1_market_stores/migration.sql` | 61 | — | قيد القراءة |
-| `prisma/migrations/20261121110000_m2_market_catalog/migration.sql` | 133 | — | قيد القراءة |
-| `prisma/migrations/20261121120000_m3_market_home/migration.sql` | 117 | — | قيد القراءة |
-| `prisma/migrations/20261121130000_m4_shoppers/migration.sql` | 98 | — | قيد القراءة |
-| `prisma/migrations/20261121140000_m5_market_cart/migration.sql` | 61 | — | قيد القراءة |
-| `prisma/migrations/20261121150000_m6_after_sales/migration.sql` | 58 | — | قيد القراءة |
-| `prisma/migrations/20261121160000_m7_market_help/migration.sql` | 123 | — | قيد القراءة |
-| `prisma/migrations/20261121170000_m7_support_tickets/migration.sql` | 60 | — | قيد القراءة |
-| `prisma/migrations/20261121180000_m8_campaigns/migration.sql` | 87 | — | قيد القراءة |
-| `prisma/migrations/20261121190000_m8_platform_rewards/migration.sql` | 87 | — | قيد القراءة |
-| `prisma/migrations/20261121200000_m9_prize_wheel/migration.sql` | 101 | — | قيد القراءة |
-| `prisma/migrations/20261121210000_m10_reels/migration.sql` | 53 | — | قيد القراءة |
-| `prisma/migrations/20261121220000_m11_store_map/migration.sql` | 10 | — | قيد القراءة |
-| `prisma/migrations/20261121230000_m12_image_search/migration.sql` | 25 | — | قيد القراءة |
-| `prisma/migrations/20261122090000_m13_online_payments/migration.sql` | 66 | — | قيد القراءة |
-| `prisma/migrations/20261122100000_m13_partner_app/migration.sql` | 58 | — | قيد القراءة |
-| `prisma/migrations/20261123090000_maintenance_cancelled_notice/migration.sql` | 17 | — | قيد القراءة |
-| `prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql` | 22 | — | قيد القراءة |
+| `prisma/schema.prisma` | 2824 | 2026-11-28 (الكتالوج + نماذج المفاتيح المعنيّة) | الفهارس والمفاتيح والقيود مقارنةً بالكتالوج بعد تطبيق الهجرات (ق-١ إلى ق-٣) |
+| `prisma/migrations/20260816193500_phase1_identity_foundation/migration.sql` | 164 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260816203000_merchant_store_session_boundary/migration.sql` | 27 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260816211500_store_scoped_catalog_and_orders/migration.sql` | 37 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260817093000_store_scoped_product_management/migration.sql` | 81 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260817201500_order_lifecycle_8a/migration.sql` | 67 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260818011500_storefront_customer_carts_reservations_9a/migration.sql` | 115 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260818020000_storefront_rate_limits_9a/migration.sql` | 10 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260824154500_phase14_staff_permissions_navigation/migration.sql` | 120 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260824160000_phase14_staff_order_actor/migration.sql` | 13 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260825120000_phase15_notification_outbox/migration.sql` | 36 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260825150000_phase16_plans_entitlements/migration.sql` | 82 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260825190000_phase17_finance_domains_registration/migration.sql` | 79 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260826120000_phase20a_product_variants/migration.sql` | 138 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260826150000_category_hierarchy/migration.sql` | 77 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260826180000_plans_management_upgrade_requests/migration.sql` | 25 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260826213000_phase20b1_coupons_prescriptions/migration.sql` | 124 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260826233000_phase20b2_abandoned_carts/migration.sql` | 12 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827090000_phase20b3_marketing_pixels/migration.sql` | 16 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827120000_md1_merchant_delight/migration.sql` | 85 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827130000_cd1_customer_delight/migration.sql` | 15 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827160000_keyset_pagination_indexes/migration.sql` | 19 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827170000_plan_recommendation_flag/migration.sql` | 21 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260827190000_md1_search_and_tag_indexes/migration.sql` | 45 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827200000_pg3_messaging_compliance/migration.sql` | 89 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260827210000_pg3_review_fixes/migration.sql` | 27 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260828090000_pg2a_inventory_movement_rescue/migration.sql` | 119 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260828090100_pg2b_store_audit_events/migration.sql` | 56 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260828090200_pg2c_soft_delete_trash/migration.sql` | 152 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260828090300_pg2d_trash_permissions/migration.sql` | 32 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260829090000_p27_12_merchant_identity_contact/migration.sql` | 64 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830090000_pg5_customer_order_note/migration.sql` | 19 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830100000_pg8_merchant_onboarding/migration.sql` | 31 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830110000_md6_store_verification/migration.sql` | 45 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830110100_md6_audit_verification_events/migration.sql` | 24 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830120000_md3_smart_messages/migration.sql` | 31 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830130000_cd2_reviews_wishlist/migration.sql` | 138 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830140000_cd3_return_requests/migration.sql` | 85 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260830150000_cd5_loyalty_points/migration.sql` | 111 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260831090000_phase19_session_devices/migration.sql` | 47 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260831100000_phase19_owner_totp/migration.sql` | 61 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260831200000_pos_foundation/migration.sql` | 174 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260901200000_wa1_manual_whatsapp/migration.sql` | 31 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260902090000_ri1_return_inspection/migration.sql` | 42 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260902200000_pos_offline_sold_at/migration.sql` | 32 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260903090000_phase19b_platform_staff/migration.sql` | 169 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260903120000_ps1_removed_staff_email_release/migration.sql` | 62 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904090000_pg6_arabic_search/migration.sql` | 260 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904100000_d46_reservation_expiry/migration.sql` | 89 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260904140000_phase19d_secrets_at_rest/migration.sql` | 63 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904140000_rt_money_ledger_loyalty/migration.sql` | 42 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904141000_rt_money_loyalty_rate_solvency/migration.sql` | 23 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904142000_rt_money_settlement_no_overlap/migration.sql` | 43 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904200000_pc1_platform_contact_settings/migration.sql` | 40 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260904210000_loy1_loyalty_value_at_earn/migration.sql` | 94 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260905090000_rt_reserved_store_slugs/migration.sql` | 90 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260905100000_rt_operational_message_caps/migration.sql` | 35 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260905110000_rt_abandoned_cart_notified_stamp/migration.sql` | 41 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260905120000_pr1_password_recovery/migration.sql` | 150 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260905140000_perf_keyset_indexes/migration.sql` | 162 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260908120000_q176_inventory_movements_keyset/migration.sql` | 7 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260908130000_q177_return_inspections_keyset/migration.sql` | 4 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260908140000_q179_customer_block_audit/migration.sql` | 15 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260908150000_q182_complaints_webhook/migration.sql` | 8 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260909100000_q185_outbox_dedupe_no_store/migration.sql` | 25 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260909110000_q186_trial_ending_reminder/migration.sql` | 37 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260909130000_q188_platform_health_alerts/migration.sql` | 24 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910120000_q198_store_banners/migration.sql` | 43 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910150000_q199_storefront_identity/migration.sql` | 79 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910160000_q201_guest_checkout/migration.sql` | 23 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910170000_q209_payment_method_switches/migration.sql` | 36 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260910180000_q202_store_traffic/migration.sql` | 38 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910190000_q210_banner_placement/migration.sql` | 29 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910200000_q211_store_pages_and_socials/migration.sql` | 37 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910210000_q218_provisioner_password/migration.sql` | 26 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910220000_q225_merchant_suspension/migration.sql` | 23 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260910230000_q227_staff_email_release/migration.sql` | 86 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260911140000_q233_settlement_contiguity/migration.sql` | 87 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260913120000_q238_product_image_variants/migration.sql` | 21 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260914090000_q242_keyset_cursor_precision/migration.sql` | 56 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20260914150000_q244_customers_manage_permission/migration.sql` | 31 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260914180000_q246_delivery_and_cod_cash/migration.sql` | 51 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260915120000_q249_services_and_availability/migration.sql` | 236 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260916090000_q250_maintenance_and_incidents/migration.sql` | 146 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20260916150000_q251_config_hierarchy/migration.sql` | 52 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261120120000_rv1_staff_provisioned_password/migration.sql` | 19 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261120130000_rv2_settlement_net_payout/migration.sql` | 18 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261120140000_p30a_plan_versions/migration.sql` | 96 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج؛ فيها حذف عمود أو تغيير نوع أو `SET NOT NULL` — مقصود وموثّق في الملفّ |
+| `prisma/migrations/20261121090000_m0_market_foundation/migration.sql` | 93 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121100000_m1_market_stores/migration.sql` | 61 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121110000_m2_market_catalog/migration.sql` | 133 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121120000_m3_market_home/migration.sql` | 117 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121130000_m4_shoppers/migration.sql` | 98 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121140000_m5_market_cart/migration.sql` | 61 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121150000_m6_after_sales/migration.sql` | 58 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121160000_m7_market_help/migration.sql` | 123 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121170000_m7_support_tickets/migration.sql` | 60 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121180000_m8_campaigns/migration.sql` | 87 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121190000_m8_platform_rewards/migration.sql` | 87 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121200000_m9_prize_wheel/migration.sql` | 101 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121210000_m10_reels/migration.sql` | 53 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121220000_m11_store_map/migration.sql` | 10 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261121230000_m12_image_search/migration.sql` | 25 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261122090000_m13_online_payments/migration.sql` | 66 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261122100000_m13_partner_app/migration.sql` | 58 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261123090000_maintenance_cancelled_notice/migration.sql` | 17 | 2026-11-28 (بحث الأنماط + الكتالوج) | مطبَّقة في الإنتاج فلا تُعدَّل — ما نتج عنها فُحص في الكتالوج |
+| `prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql` | 22 | 2026-11-28 (كاملاً) | هجرة هذه الدفعة |
```

</details>

## a068734 — test(ci): every test file is run by CI — pc1 was not

التاريخ: 2026-11-28

> Review batch 12. pc1.platform-contact.integration.mjs had a script and no CI
> step: the only proof that a platform-staff supervisor holding all nine
> permission codes cannot repoint the platform's published support number, and
> that the owner's password survives an email change, ran on no push. An
> earlier audit named it; nothing stopped the next one.
> ci-wiring.guard.mjs (pnpm ci:wiring) follows every CI step and the package
> scripts it runs, and imports between tests: it failed naming pc1 before the
> new step, passes after. A file run by hand on purpose is listed with why
> (perf-index-evidence, which produces the plans keyset-index reads).

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 6 | 0 | — ← 602–604، — ← 800–802 |
| `docs/GUARDS_AND_RATCHETS.md` | عُدّل | 1 | 0 | — ← 119 |
| `package.json` | عُدّل | 1 | 0 | — ← 173 |
| `phase1-backend/tests/ci-wiring.guard.mjs` | أُضيف | 65 | 0 | — ← 1–65 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index db104ef..4119fff 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -601,2 +601,5 @@ jobs:
         run: pnpm docs:fresh
+
+      - name: Guard — every test file in the repository is run by CI (review batch 12)
+        run: pnpm ci:wiring
       - name: Integration — a rate limit whose key the caller chooses is not a limit (ق-194)
@@ -796,2 +799,5 @@ jobs:
 
+      - name: "Integration — PC-1 platform contact and the owner's sign-in email (review batch 12)"
+        run: pnpm pc1:test
+
       - name: "Guard — a new ledger entry type must not subtract by default"
diff --git a/docs/GUARDS_AND_RATCHETS.md b/docs/GUARDS_AND_RATCHETS.md
index bc36e3f..eba8c03 100644
--- a/docs/GUARDS_AND_RATCHETS.md
+++ b/docs/GUARDS_AND_RATCHETS.md
@@ -118,2 +118,3 @@
 | `paged-screens` | `pnpm paged:screens` — كلّ شاشة تقرأ قائمةً مقسّمة إلى صفحات (حسب وثيقة الواجهة) تتجاوز صفحتها الأولى: «تحميل المزيد» أو كلّ الصفحات لمنتقٍ، عبر `client/src/lib/paged-list.ts`؛ والاستثناء مكتوب السبب (مراجعة الدفعة ٧، ت-٤) |
+| `ci-wiring` | `pnpm ci:wiring` — كلّ ملفّ اختبار في `phase1-backend/tests` يشغّله CI: خطوةٌ تسمّيه، أو سكربتٌ تشغّله خطوة، أو اختبارٌ يشغّله CI يستورده؛ وما يُشغَّل باليد مكتوب السبب (مراجعة الدفعة ١٢، وُجد `pc1` بلا خطوة) |
 | `inline-components` | `pnpm inline:components` — لا مكوّن يُعرَّف داخل جسم مكوّن آخر، وإلّا أُعيد تركيبه مع كلّ عرض وضاع ما كُتب فيه (مراجعة الدفعة ٧، ت-٦) |
diff --git a/package.json b/package.json
index c19f911..adc0af0 100644
--- a/package.json
+++ b/package.json
@@ -172,2 +172,3 @@
     "docs:fresh": "node phase1-backend/tests/docs-freshness.guard.mjs",
+    "ci:wiring": "node phase1-backend/tests/ci-wiring.guard.mjs",
     "ratelimit:key": "node --import tsx phase1-backend/tests/rate-limit-key.integration.mjs",
diff --git a/phase1-backend/tests/ci-wiring.guard.mjs b/phase1-backend/tests/ci-wiring.guard.mjs
new file mode 100644
index 0000000..4c7a4d2
--- /dev/null
+++ b/phase1-backend/tests/ci-wiring.guard.mjs
@@ -0,0 +1,65 @@
+/**
+ * Review batch 12 — every test file in the repository is run by CI.
+ *
+ * Found in batch 12: `pc1.platform-contact.integration.mjs` had a `pc1:test` script and no CI
+ * step, so the only proof that a platform-staff supervisor holding all nine permission codes
+ * cannot repoint the platform's published support number (and that the owner's password
+ * survives an email change) ran on no push. An earlier audit had named it
+ * (`AUDIT_FINDINGS_PHASES_11-20.md`); nothing stopped the next one.
+ *
+ * The test: every `phase1-backend/tests/*.mjs` is named by a CI step, or by a package script
+ * a CI step runs (followed through `pnpm x` chains), or imported by a test that is. A file run
+ * on purpose by hand only says so in `BY_HAND` with why.
+ */
+import assert from "node:assert/strict";
+import fs from "node:fs";
+import path from "node:path";
+import { fileURLToPath } from "node:url";
+
+const HERE = path.dirname(fileURLToPath(import.meta.url));
+const ROOT = path.resolve(HERE, "..", "..");
+const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts;
+const ci = fs.readFileSync(path.join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
+
+/** Files that are run by hand, and why. */
+const BY_HAND = new Map([
+  [
+    "perf-index-evidence.mjs",
+    "produces the plans `keyset-index.guard` reads; run when an index changes (pnpm perf:evidence)",
+  ],
+]);
+
+const PNPM = /pnpm (?:run |-s )?([\w:.-]+)/g;
+const reached = new Set();
+const pending = [...ci.matchAll(PNPM)].map((match) => match[1]);
+while (pending.length) {
+  const name = pending.pop();
+  if (reached.has(name) || !scripts[name]) continue;
+  reached.add(name);
+  for (const match of scripts[name].matchAll(PNPM)) pending.push(match[1]);
+}
+const run = ci + [...reached].map((name) => scripts[name]).join("\n");
+
+const files = fs.readdirSync(HERE).filter((name) => name.endsWith(".mjs"));
+const ran = new Set(files.filter((name) => run.includes(name)));
+// a file imported by a test that runs, runs with it
+for (let grew = true; grew; ) {
+  grew = false;
+  for (const name of files) {
+    if (ran.has(name)) continue;
+    const importer = [...ran].find((other) =>
+      fs.readFileSync(path.join(HERE, other), "utf8").includes(`./${name}`)
+    );
+    if (importer) {
+      ran.add(name);
+      grew = true;
+    }
+  }
+}
+
+const unrun = files.filter((name) => !ran.has(name) && !BY_HAND.has(name));
+assert.deepEqual(unrun, [], `Test files CI never runs:\n  ${unrun.join("\n  ")}`);
+const stale = [...BY_HAND.keys()].filter((name) => !files.includes(name) || ran.has(name));
+assert.deepEqual(stale, [], `BY_HAND names a file that is gone or now runs in CI: ${stale}`);
+
+console.log(JSON.stringify({ suite: "ci-wiring", status: "passed", files: files.length }));
```

</details>

## 50532a3 — docs(review): open the batch 12 log — every test file, and the three tools that review them

التاريخ: 2026-11-28

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-12-tests.md` | أُضيف | 218 | 0 | — ← 1–218 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
new file mode 100644
index 0000000..26a8a2a
--- /dev/null
+++ b/docs/review/batch-12-tests.md
@@ -0,0 +1,218 @@
+# سجلّ الدفعة ١٢ — الاختبارات
+
+النطاق (الخطّة §٣، الدفعة ١٢): `phase1-backend/tests/**` — هل يتحقّق كلّ اختبار ممّا يدّعيه؟ هل يترك حالةً تؤثّر في غيره؟
+
+الطريقة، بثلاث أدوات لا بالقراءة وحدها:
+
+1. **هل يُشغَّل أصلاً؟** حارس `ci-wiring` يتتبّع كلّ خطوة CI وسكربتاتها واستيراد الاختبارات بعضها بعضاً.
+2. **هل يتحقّق ممّا يدّعيه؟** كسرٌ متعمَّد لسطر حرج واحد في كلّ مرّة (مال، مخزون، أمان، ترتيب المتاجر)، ثمّ تشغيل الاختبارات التي تذكره: إن نجحت والكود مكسور فالاختبار لا يتحقّق ممّا يدّعيه.
+3. **هل يترك حالة؟** بصمة (md5) لجداول إعداد المنصّة المشتركة بعد كلّ خطوة CI: الخطوة التي تغيّر جدولاً مشتركاً ولا تعيده مرشّحة، وتُقرأ.
+
+| الملفّ | الأسطر | قُرئ في | النتائج |
+|---|---|---|---|
+| `phase1-backend/tests/api-edge.integration.mjs` | 111 | — | قيد المراجعة |
+| `phase1-backend/tests/apiv1.integration.mjs` | 284 | — | قيد المراجعة |
+| `phase1-backend/tests/availability.integration.mjs` | 699 | — | قيد المراجعة |
+| `phase1-backend/tests/availability.unit.mjs` | 305 | — | قيد المراجعة |
+| `phase1-backend/tests/backup-recovery.guard.mjs` | 375 | — | قيد المراجعة |
+| `phase1-backend/tests/baghdad-time.guard.mjs` | 100 | — | قيد المراجعة |
+| `phase1-backend/tests/brand-name.guard.mjs` | 107 | — | قيد المراجعة |
+| `phase1-backend/tests/capability-registry.guard.mjs` | 179 | — | قيد المراجعة |
+| `phase1-backend/tests/category-hierarchy.integration.mjs` | 506 | — | قيد المراجعة |
+| `phase1-backend/tests/cd1.integration.mjs` | 1011 | — | قيد المراجعة |
+| `phase1-backend/tests/cd2.integration.mjs` | 977 | — | قيد المراجعة |
+| `phase1-backend/tests/cd3.integration.mjs` | 432 | — | قيد المراجعة |
+| `phase1-backend/tests/cd5.integration.mjs` | 934 | — | قيد المراجعة |
+| `phase1-backend/tests/checkout-payload.guard.mjs` | 120 | — | قيد المراجعة |
+| `phase1-backend/tests/ci-wiring.guard.mjs` | 59 | — | قيد المراجعة |
+| `phase1-backend/tests/ci-workflow.guard.mjs` | 78 | — | قيد المراجعة |
+| `phase1-backend/tests/client-ip.unit.mjs` | 99 | — | قيد المراجعة |
+| `phase1-backend/tests/column-round-trip.guard.mjs` | 148 | — | قيد المراجعة |
+| `phase1-backend/tests/complaints-webhook.integration.mjs` | 308 | — | قيد المراجعة |
+| `phase1-backend/tests/compression.guard.mjs` | 187 | — | قيد المراجعة |
+| `phase1-backend/tests/config.integration.mjs` | 483 | — | قيد المراجعة |
+| `phase1-backend/tests/config.unit.mjs` | 201 | — | قيد المراجعة |
+| `phase1-backend/tests/contract.list-envelope.integration.mjs` | 608 | — | قيد المراجعة |
+| `phase1-backend/tests/cookie-secure-check.mjs` | 168 | — | قيد المراجعة |
+| `phase1-backend/tests/copy-tone.guard.mjs` | 322 | — | قيد المراجعة |
+| `phase1-backend/tests/csrf-origin.guard.mjs` | 87 | — | قيد المراجعة |
+| `phase1-backend/tests/customer-block.integration.mjs` | 279 | — | قيد المراجعة |
+| `phase1-backend/tests/database-url.unit.mjs` | 107 | — | قيد المراجعة |
+| `phase1-backend/tests/delivery-cod.integration.mjs` | 480 | — | قيد المراجعة |
+| `phase1-backend/tests/demo-mode.integration.mjs` | 717 | — | قيد المراجعة |
+| `phase1-backend/tests/docs-freshness.guard.mjs` | 209 | — | قيد المراجعة |
+| `phase1-backend/tests/domain-events.integration.mjs` | 167 | — | قيد المراجعة |
+| `phase1-backend/tests/env-preflight.unit.mjs` | 433 | — | قيد المراجعة |
+| `phase1-backend/tests/fk-index.integration.mjs` | 48 | — | قيد المراجعة |
+| `phase1-backend/tests/fk-store.integration.mjs` | 130 | — | قيد المراجعة |
+| `phase1-backend/tests/frozen-clock.guard.mjs` | 119 | — | قيد المراجعة |
+| `phase1-backend/tests/governorates.unit.mjs` | 156 | — | قيد المراجعة |
+| `phase1-backend/tests/graceful-shutdown.unit.mjs` | 238 | — | قيد المراجعة |
+| `phase1-backend/tests/guest-checkout.integration.mjs` | 568 | — | قيد المراجعة |
+| `phase1-backend/tests/http-mail.unit.mjs` | 226 | — | قيد المراجعة |
+| `phase1-backend/tests/identity-boundary.unit.mjs` | 121 | — | قيد المراجعة |
+| `phase1-backend/tests/image-embedding.unit.mjs` | 72 | — | قيد المراجعة |
+| `phase1-backend/tests/image-upload-atomic.integration.mjs` | 204 | — | قيد المراجعة |
+| `phase1-backend/tests/image-variants.unit.mjs` | 257 | — | قيد المراجعة |
+| `phase1-backend/tests/inline-components.guard.mjs` | 52 | — | قيد المراجعة |
+| `phase1-backend/tests/inventory-cas.integration.mjs` | 295 | — | قيد المراجعة |
+| `phase1-backend/tests/inventory-movements.integration.mjs` | 267 | — | قيد المراجعة |
+| `phase1-backend/tests/keys-rotation-check.mjs` | 315 | — | قيد المراجعة |
+| `phase1-backend/tests/keyset-index.guard.mjs` | 469 | — | قيد المراجعة |
+| `phase1-backend/tests/ledger-sign.guard.mjs` | 127 | — | قيد المراجعة |
+| `phase1-backend/tests/list-cursor.unit.mjs` | 229 | — | قيد المراجعة |
+| `phase1-backend/tests/list-envelope.guard.mjs` | 355 | — | قيد المراجعة |
+| `phase1-backend/tests/logging.guard.mjs` | 530 | — | قيد المراجعة |
+| `phase1-backend/tests/login-counter.guard.mjs` | 86 | — | قيد المراجعة |
+| `phase1-backend/tests/logout-reachable.guard.mjs` | 98 | — | قيد المراجعة |
+| `phase1-backend/tests/loyalty-mirror.guard.mjs` | 95 | — | قيد المراجعة |
+| `phase1-backend/tests/mail-probe.unit.mjs` | 175 | — | قيد المراجعة |
+| `phase1-backend/tests/maintenance.integration.mjs` | 931 | — | قيد المراجعة |
+| `phase1-backend/tests/market-account.browser-acceptance.mjs` | 242 | — | قيد المراجعة |
+| `phase1-backend/tests/market-account.integration.mjs` | 446 | — | قيد المراجعة |
+| `phase1-backend/tests/market-campaigns.browser-acceptance.mjs` | 229 | — | قيد المراجعة |
+| `phase1-backend/tests/market-campaigns.integration.mjs` | 568 | — | قيد المراجعة |
+| `phase1-backend/tests/market-cart.browser-acceptance.mjs` | 274 | — | قيد المراجعة |
+| `phase1-backend/tests/market-cart.integration.mjs` | 562 | — | قيد المراجعة |
+| `phase1-backend/tests/market-catalog.browser-acceptance.mjs` | 224 | — | قيد المراجعة |
+| `phase1-backend/tests/market-catalog.integration.mjs` | 621 | — | قيد المراجعة |
+| `phase1-backend/tests/market-error-text.unit.mjs` | 35 | — | قيد المراجعة |
+| `phase1-backend/tests/market-foundation.integration.mjs` | 183 | — | قيد المراجعة |
+| `phase1-backend/tests/market-help.browser-acceptance.mjs` | 315 | — | قيد المراجعة |
+| `phase1-backend/tests/market-help.integration.mjs` | 610 | — | قيد المراجعة |
+| `phase1-backend/tests/market-home.browser-acceptance.mjs` | 240 | — | قيد المراجعة |
+| `phase1-backend/tests/market-home.integration.mjs` | 549 | — | قيد المراجعة |
+| `phase1-backend/tests/market-map.browser-acceptance.mjs` | 219 | — | قيد المراجعة |
+| `phase1-backend/tests/market-map.integration.mjs` | 251 | — | قيد المراجعة |
+| `phase1-backend/tests/market-orders.browser-acceptance.mjs` | 267 | — | قيد المراجعة |
+| `phase1-backend/tests/market-orders.integration.mjs` | 545 | — | قيد المراجعة |
+| `phase1-backend/tests/market-partner.browser-acceptance.mjs` | 209 | — | قيد المراجعة |
+| `phase1-backend/tests/market-partner.integration.mjs` | 490 | — | قيد المراجعة |
+| `phase1-backend/tests/market-payments.browser-acceptance.mjs` | 245 | — | قيد المراجعة |
+| `phase1-backend/tests/market-payments.integration.mjs` | 636 | — | قيد المراجعة |
+| `phase1-backend/tests/market-reels.browser-acceptance.mjs` | 300 | — | قيد المراجعة |
+| `phase1-backend/tests/market-reels.integration.mjs` | 446 | — | قيد المراجعة |
+| `phase1-backend/tests/market-rewards.browser-acceptance.mjs` | 269 | — | قيد المراجعة |
+| `phase1-backend/tests/market-rewards.integration.mjs` | 505 | — | قيد المراجعة |
+| `phase1-backend/tests/market-score.unit.mjs` | 172 | — | قيد المراجعة |
+| `phase1-backend/tests/market-shell.browser-acceptance.mjs` | 143 | — | قيد المراجعة |
+| `phase1-backend/tests/market-stores.browser-acceptance.mjs` | 269 | — | قيد المراجعة |
+| `phase1-backend/tests/market-stores.integration.mjs` | 542 | — | قيد المراجعة |
+| `phase1-backend/tests/market-support.browser-acceptance.mjs` | 344 | — | قيد المراجعة |
+| `phase1-backend/tests/market-support.integration.mjs` | 541 | — | قيد المراجعة |
+| `phase1-backend/tests/market-visual.browser-acceptance.mjs` | 291 | — | قيد المراجعة |
+| `phase1-backend/tests/market-visual.integration.mjs` | 326 | — | قيد المراجعة |
+| `phase1-backend/tests/market-wheel.browser-acceptance.mjs` | 178 | — | قيد المراجعة |
+| `phase1-backend/tests/market-wheel.integration.mjs` | 597 | — | قيد المراجعة |
+| `phase1-backend/tests/marketing-recipient-cap.integration.mjs` | 181 | — | قيد المراجعة |
+| `phase1-backend/tests/md1.integration.mjs` | 2091 | — | قيد المراجعة |
+| `phase1-backend/tests/md3.integration.mjs` | 461 | — | قيد المراجعة |
+| `phase1-backend/tests/md6.integration.mjs` | 408 | — | قيد المراجعة |
+| `phase1-backend/tests/merchant-home.integration.mjs` | 290 | — | قيد المراجعة |
+| `phase1-backend/tests/merchant-screens.guard.mjs` | 57 | — | قيد المراجعة |
+| `phase1-backend/tests/merchant-suspension.integration.mjs` | 512 | — | قيد المراجعة |
+| `phase1-backend/tests/messaging-caps.integration.mjs` | 219 | — | قيد المراجعة |
+| `phase1-backend/tests/migration-rehearsal.integration.mjs` | 184 | — | قيد المراجعة |
+| `phase1-backend/tests/module-registry.unit.mjs` | 108 | — | قيد المراجعة |
+| `phase1-backend/tests/oldest-first-list.unit.mjs` | 29 | — | قيد المراجعة |
+| `phase1-backend/tests/openapi.guard.mjs` | 337 | — | قيد المراجعة |
+| `phase1-backend/tests/order-export.unit.mjs` | 24 | — | قيد المراجعة |
+| `phase1-backend/tests/order-money.guard.mjs` | 214 | — | قيد المراجعة |
+| `phase1-backend/tests/order-transitions-mirror.guard.mjs` | 105 | — | قيد المراجعة |
+| `phase1-backend/tests/outcome-vocabulary.guard.mjs` | 112 | — | قيد المراجعة |
+| `phase1-backend/tests/owner-bootstrap.integration.mjs` | 122 | — | قيد المراجعة |
+| `phase1-backend/tests/owner-surface.guard.mjs` | 108 | — | قيد المراجعة |
+| `phase1-backend/tests/p27-brand.integration.mjs` | 911 | — | قيد المراجعة |
+| `phase1-backend/tests/paged-screens.guard.mjs` | 150 | — | قيد المراجعة |
+| `phase1-backend/tests/password-hash.unit.mjs` | 166 | — | قيد المراجعة |
+| `phase1-backend/tests/password-mirror.guard.mjs` | 220 | — | قيد المراجعة |
+| `phase1-backend/tests/password-policy-check.mjs` | 197 | — | قيد المراجعة |
+| `phase1-backend/tests/payment-methods.integration.mjs` | 260 | — | قيد المراجعة |
+| `phase1-backend/tests/pc1.platform-contact.integration.mjs` | 673 | — | قيد المراجعة |
+| `phase1-backend/tests/perf-budget.guard.mjs` | 100 | — | قيد المراجعة |
+| `phase1-backend/tests/perf-index-evidence.mjs` | 478 | — | قيد المراجعة |
+| `phase1-backend/tests/pg1.integration.mjs` | 393 | — | قيد المراجعة |
+| `phase1-backend/tests/pg2.browser-acceptance.mjs` | 624 | — | قيد المراجعة |
+| `phase1-backend/tests/pg2.integration.mjs` | 2465 | — | قيد المراجعة |
+| `phase1-backend/tests/pg3.integration.mjs` | 709 | — | قيد المراجعة |
+| `phase1-backend/tests/pg6.arabic-search.integration.mjs` | 735 | — | قيد المراجعة |
+| `phase1-backend/tests/phase10.composite-server.runtime.mjs` | 156 | — | قيد المراجعة |
+| `phase1-backend/tests/phase13.browser-flow.mjs` | 131 | — | قيد المراجعة |
+| `phase1-backend/tests/phase14.browser-acceptance.mjs` | 327 | — | قيد المراجعة |
+| `phase1-backend/tests/phase15.browser-acceptance.mjs` | 231 | — | قيد المراجعة |
+| `phase1-backend/tests/phase16.browser-acceptance.mjs` | 186 | — | قيد المراجعة |
+| `phase1-backend/tests/phase17.browser-acceptance.mjs` | 283 | — | قيد المراجعة |
+| `phase1-backend/tests/phase19a.sessions.integration.mjs` | 355 | — | قيد المراجعة |
+| `phase1-backend/tests/phase19b.owner-totp.integration.mjs` | 437 | — | قيد المراجعة |
+| `phase1-backend/tests/phase19c.password-change.integration.mjs` | 340 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20a.browser-acceptance.mjs` | 429 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20a.variants.integration.mjs` | 701 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b.browser-acceptance.mjs` | 515 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b1.integration.mjs` | 1207 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b2.integration.mjs` | 953 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b3.integration.mjs` | 810 | — | قيد المراجعة |
+| `phase1-backend/tests/phase6.browser-flow.mjs` | 140 | — | قيد المراجعة |
+| `phase1-backend/tests/phase7.browser-flow.mjs` | 184 | — | قيد المراجعة |
+| `phase1-backend/tests/phase7.product-management.integration.mjs` | 643 | — | قيد المراجعة |
+| `phase1-backend/tests/phase8a.order-lifecycle.integration.mjs` | 355 | — | قيد المراجعة |
+| `phase1-backend/tests/phase8b.browser-acceptance.mjs` | 458 | — | قيد المراجعة |
+| `phase1-backend/tests/phase9a.storefront.integration.mjs` | 1289 | — | قيد المراجعة |
+| `phase1-backend/tests/phase9b.browser-acceptance.mjs` | 562 | — | قيد المراجعة |
+| `phase1-backend/tests/phase9b.cookie-session.acceptance.mjs` | 258 | — | قيد المراجعة |
+| `phase1-backend/tests/phone-normalisation.unit.mjs` | 127 | — | قيد المراجعة |
+| `phase1-backend/tests/plans-management.integration.mjs` | 518 | — | قيد المراجعة |
+| `phase1-backend/tests/platform-health.integration.mjs` | 193 | — | قيد المراجعة |
+| `phase1-backend/tests/platform-nav.guard.mjs` | 168 | — | قيد المراجعة |
+| `phase1-backend/tests/pos-offline.browser-acceptance.mjs` | 581 | — | قيد المراجعة |
+| `phase1-backend/tests/pos-race.integration.mjs` | 212 | — | قيد المراجعة |
+| `phase1-backend/tests/pos.browser-acceptance.mjs` | 629 | — | قيد المراجعة |
+| `phase1-backend/tests/pos.integration.mjs` | 1088 | — | قيد المراجعة |
+| `phase1-backend/tests/pr1.browser-acceptance.mjs` | 331 | — | قيد المراجعة |
+| `phase1-backend/tests/pr1.password-recovery.integration.mjs` | 1049 | — | قيد المراجعة |
+| `phase1-backend/tests/price-label.unit.mjs` | 20 | — | قيد المراجعة |
+| `phase1-backend/tests/ps1.browser-acceptance.mjs` | 263 | — | قيد المراجعة |
+| `phase1-backend/tests/ps1.platform-staff.integration.mjs` | 1470 | — | قيد المراجعة |
+| `phase1-backend/tests/public-bytes-cache.guard.mjs` | 135 | — | قيد المراجعة |
+| `phase1-backend/tests/public-rails.integration.mjs` | 288 | — | قيد المراجعة |
+| `phase1-backend/tests/rate-limit-key.integration.mjs` | 233 | — | قيد المراجعة |
+| `phase1-backend/tests/ready-endpoint.integration.mjs` | 150 | — | قيد المراجعة |
+| `phase1-backend/tests/rehearsal.e2e.mjs` | 330 | — | قيد المراجعة |
+| `phase1-backend/tests/restore-args.unit.mjs` | 102 | — | قيد المراجعة |
+| `phase1-backend/tests/retention.integration.mjs` | 948 | — | قيد المراجعة |
+| `phase1-backend/tests/review-fixes.integration.mjs` | 459 | — | قيد المراجعة |
+| `phase1-backend/tests/ri1.return-inspection.integration.mjs` | 654 | — | قيد المراجعة |
+| `phase1-backend/tests/schema-fields-sent.guard.mjs` | 92 | — | قيد المراجعة |
+| `phase1-backend/tests/search-mirror.guard.mjs` | 337 | — | قيد المراجعة |
+| `phase1-backend/tests/security-headers.guard.mjs` | 580 | — | قيد المراجعة |
+| `phase1-backend/tests/security-pass.acceptance.mjs` | 559 | — | قيد المراجعة |
+| `phase1-backend/tests/sentry-scrub.unit.mjs` | 162 | — | قيد المراجعة |
+| `phase1-backend/tests/serializable-retry.unit.mjs` | 227 | — | قيد المراجعة |
+| `phase1-backend/tests/store-banners.integration.mjs` | 401 | — | قيد المراجعة |
+| `phase1-backend/tests/storefront-config.guard.mjs` | 118 | — | قيد المراجعة |
+| `phase1-backend/tests/storefront-config.integration.mjs` | 635 | — | قيد المراجعة |
+| `phase1-backend/tests/storefront-routes.guard.mjs` | 89 | — | قيد المراجعة |
+| `phase1-backend/tests/surface.guard.mjs` | 366 | — | قيد المراجعة |
+| `phase1-backend/tests/sw-precache.guard.mjs` | 164 | — | قيد المراجعة |
+| `phase1-backend/tests/template-residue.guard.mjs` | 135 | — | قيد المراجعة |
+| `phase1-backend/tests/theme-tokens.guard.mjs` | 97 | — | قيد المراجعة |
+| `phase1-backend/tests/totp-qr.unit.mjs` | 75 | — | قيد المراجعة |
+| `phase1-backend/tests/totp-rfc-check.mjs` | 34 | — | قيد المراجعة |
+| `phase1-backend/tests/trial-expiry.integration.mjs` | 327 | — | قيد المراجعة |
+| `phase1-backend/tests/ui-conventions.guard.mjs` | 64 | — | قيد المراجعة |
+| `phase1-backend/tests/upload-limits.guard.mjs` | 158 | — | قيد المراجعة |
+| `phase1-backend/tests/validation-adoption.guard.mjs` | 100 | — | قيد المراجعة |
+| `phase1-backend/tests/wa1.whatsapp-manual.integration.mjs` | 497 | — | قيد المراجعة |
+| `phase1-backend/tests/worker-scheduling.unit.mjs` | 280 | — | قيد المراجعة |
+| `phase1-backend/tests/worker-timers.guard.mjs` | 94 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/child-process.mjs` | 28 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/deleted-leak-guard.ts` | 338 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/fake-notification-provider.ts` | 46 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/login-timing.ts` | 91 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/own-provisioned-password.ts` | 55 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/own-staff-password.ts` | 60 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/plan-terms.ts` | 28 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/register-merchant.ts` | 61 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/test-database-guard.ts` | 39 | — | قيد المراجعة |
+
+## النتائج
+
```

</details>

## 188554e — test(db): the store-match ledger probe builds its own rows

التاريخ: 2026-11-28

> In the full CI run fk:store found no order to probe: the suites before it
> leave an empty database. The probe now creates, inside a rolled-back
> transaction, a merchant with two stores and an order in the second, and
> writes a ledger line for the first naming it — refused by the guard. The
> copy-based tries stay, as a report: they depend on what rows exist.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `phase1-backend/tests/fk-store.integration.mjs` | عُدّل | 20 | 8 | 113–118 ← 113–131، 121 ← 134، 132 ← — |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/phase1-backend/tests/fk-store.integration.mjs b/phase1-backend/tests/fk-store.integration.mjs
index 477457c..2a40775 100644
--- a/phase1-backend/tests/fk-store.integration.mjs
+++ b/phase1-backend/tests/fk-store.integration.mjs
@@ -112,11 +112,24 @@ for (const key of keys) {
 }
-// The money key gets a probe of its own, so it never depends on a ledger row to copy: a line
-// for one store that names another store's order.
-const ledgerProbe = `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd,
-    delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
-  SELECT s.id, o.id, 'order_completed', 0, 0, 0, 0, 'probe'
-    FROM store_orders o JOIN stores s ON s.id <> o.store_id LIMIT 1`;
+// The money key gets a probe of its own, so it never depends on rows other suites left: inside a
+// transaction that is rolled back, two stores of one merchant, an order in the second, and a
+// ledger line for the first that names it.
+const tag = `fkstore${Date.now()}`;
+const [merchant, storeA, storeB, order] = ["a1", "b1", "b2", "c1"].map(
+  (end) => `00000000-0000-4000-8000-0000000000${end}`
+);
+const ledgerProbe = [
+  `INSERT INTO merchants (id, email, password_hash, business_name)
+     VALUES ('${merchant}', '${tag}@example.test', 'x', 'probe')`,
+  `INSERT INTO stores (id, merchant_id, name, slug, default_subdomain)
+     VALUES ('${storeA}', '${merchant}', 'a', '${tag}-a', '${tag}-a'),
+            ('${storeB}', '${merchant}', 'b', '${tag}-b', '${tag}-b')`,
+  `INSERT INTO store_orders (id, store_id, order_number, status, customer_name, total_iqd)
+     VALUES ('${order}', '${storeB}', '${tag}', 'new', 'probe', 0)`,
+  `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd,
+     delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
+   VALUES ('${storeA}', '${order}', 'order_completed', 0, 0, 0, 0, 'probe')`,
+];
 await assert.rejects(
   prisma.$transaction(async (tx) => {
-    assert.equal(await tx.$executeRawUnsafe(ledgerProbe), 1, "two stores and an order to probe");
+    for (const sql of ledgerProbe) await tx.$executeRawUnsafe(sql);
     throw ROLLBACK;
@@ -131,3 +144,2 @@ assert.deepEqual(
 );
-assert.ok(refused.length >= 4, `the refusal was tried on a few keys (${refused.join(", ")})`);
```

</details>

## 37e9a7d — fix(db): the money and state columns refuse what the code never writes

التاريخ: 2026-11-29

> Three ledger amounts had no CHECK: a line holds magnitudes (its type says
> which way the money goes, a return subtracts the completion's amounts), so a
> negative one is subtracted twice, and the table is append-only. The
> instalment fee likewise, and store_orders.payment_status was free text.
> The status list is the six values checkout, the card and refund paths write,
> the same six the merchant dashboard labels. A first draft listed four; the
> delivery suite refused it (instalments) — two test fixtures wrote "pending",
> which the app never writes, and now write the real default "unpaid".
> NOT VALID, so old rows never block a deploy. db-checks.integration.mjs builds
> a merchant, store and order inside a rolled-back transaction and writes each
> forbidden value: all four were accepted before the migration, refused after.
> A suspected missing lowercase check on platform staff emails was dropped:
> a trigger already lowercases it, as on every account table.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 797–799 |
| `docs/PROJECT_STATE.md` | عُدّل | 1 | 1 | 39 ← 39 |
| `docs/review/batch-11-database.md` | عُدّل | 16 | 0 | — ← 135–150 |
| `package.json` | عُدّل | 1 | 0 | — ← 102 |
| `phase1-backend/tests/contract.list-envelope.integration.mjs` | عُدّل | 2 | 2 | 288 ← 288، 558 ← 558 |
| `phase1-backend/tests/db-checks.integration.mjs` | أُضيف | 105 | 0 | — ← 1–105 |
| `phase1-backend/tests/delivery-cod.integration.mjs` | عُدّل | 1 | 1 | 136 ← 136 |
| `prisma/migrations/20261129090000_money_and_state_checks/migration.sql` | أُضيف | 28 | 0 | — ← 1–28 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index 4119fff..0110c42 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -796,2 +796,5 @@ jobs:
 
+      - name: "Integration — review batch 11: money and state columns refuse what the code never writes"
+        run: pnpm db:checks
+
       - name: "Integration — 19-ب (ق-143) platform staff: identity, permissions, audit"
diff --git a/docs/PROJECT_STATE.md b/docs/PROJECT_STATE.md
index 760efc6..048829e 100644
--- a/docs/PROJECT_STATE.md
+++ b/docs/PROJECT_STATE.md
@@ -38,3 +38,3 @@
 |---|---|
-| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٧ هجرة** في المستودع حتى `20261128100000_store_match_guards` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
+| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٨ هجرة** في المستودع حتى `20261129090000_money_and_state_checks` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
 | الهويات | **خمس هويات جلسات منفصلة**: `platform_owner` · `platform_staff` · `merchant` · `staff` · `customer` — وكل تبديل هوية يسقط إلى الزبون بصمت |
diff --git a/docs/review/batch-11-database.md b/docs/review/batch-11-database.md
index 5453f66..e4faa79 100644
--- a/docs/review/batch-11-database.md
+++ b/docs/review/batch-11-database.md
@@ -134 +134,17 @@
 
+### ق-٣ — أعمدة مال وحالة بلا قيد
+
+- `ledger_entries.subtotal_iqd` و`delivery_fee_iqd` و`commission_iqd`: القيد يحفظ مقادير ونوعُه يحدّد الاتّجاه (الإرجاع ينسخ مبالغ الإتمام ويطرحها)؛ مبلغ سالب يُطرح مرّتين، والجدول للإضافة فقط فلا يُصلَح. عموداه الآخران (الخصمان) يرفضان السالب، وهذه الثلاثة لا.
+- `market_payments.fee_iqd`: رسم التقسيط يُضاف إلى السعر.
+- `store_orders.payment_status`: نصّ حرّ، والكود يكتب ست قيم (`unpaid`، `awaiting_transfer`، `awaiting_payment`، `instalments`، `paid`، `refunded`) وتسمّيها لوحة التاجر نفسها. أوّل مسودّة للقيد عدّت أربعاً فقط فرفضها اختبار التوصيل — بحثي فاتته قيمتان تُكتبان من جدول، والاختبارات أمسكتها. اختباران قديمان كانا يكتبان `pending` (لا يكتبها التطبيق) — صارا `unpaid`، القيمة الافتراضيّة الحقيقيّة، ولا يتغيّر ما يختبرانه (المبلغ المحصّل عند التسليم لا يصفر إلّا لـ`paid` و`refunded`).
+- جُرِّب قبل الإصلاح: الحالات الأربع (ثلاثة مبالغ سالبة وحالة دفع مجهولة) قُبلت.
+- الإصلاح: الهجرة `20261129090000_money_and_state_checks` — `NOT VALID`، فتربط كلّ كتابة جديدة ولا تُعيد قراءة الصفوف القديمة، فلا تعطّل النشر.
+- الاختبار: `db-checks.integration.mjs` (`pnpm db:checks`) — يبني تاجراً ومتجراً وطلباً داخل معاملة تُلغى، ويكتب كلّ قيمة ممنوعة؛ فشل بالأربع قبل الهجرة ونجح بعدها، ويسأل الكتالوج والبيانات.
+- **نتيجة أُسقطت بعد التحقّق:** ظننتُ بريد موظّفي المنصّة بلا قيد الأحرف الصغيرة. التجربة أظهرت أنّ مُشغِّلاً (`codiq_guard_owner_merchant_staff_email`) يصغّره قبل الكتابة، كما في بقيّة الحسابات — فلا خلل، ولم يُضَف قيد.
+
+### ما فُحص ولم يُصلَح
+
+- **أعمدة المال `integer`** (٤٦ عموداً): أقصاها ٢٬١٤٧٬٤٨٣٬٦٤٧ د.ع. تسويةُ متجر واحد لفترة واحدة تتجاوزها فقط بمبيعات تفوق ~١٫٦ مليون دولار في الفترة. توسيعها إلى `bigint` يغيّر نوع البيانات في Prisma والكود كلّه (`BigInt` لا يُرسَل JSON) — حدّ مكتوب، لا إصلاح في هذه المراجعة.
+- **الحذف المتتالي إلى جداول المال والتدقيق** (`loyalty_entries`، `store_audit_events`، `market_payment_events`): آباؤها (المتاجر، الزبائن، الطلبات، الدفعات) لا يحذفها التطبيق حذفاً حقيقيّاً أبداً — بُحث في الكود كلّه — فالمتتالي لا يعمل.
+- **الأعمدة الزمنيّة**: ٣٠٠ عمود كلّها `timestamptz`؛ لا عمود بلا منطقة زمنيّة.
+- **الإحداثيّات** `double precision`: مقبول للخرائط.
diff --git a/package.json b/package.json
index adc0af0..1b4b2ef 100644
--- a/package.json
+++ b/package.json
@@ -101,2 +101,3 @@
     "fk:store": "tsx phase1-backend/tests/fk-store.integration.mjs",
+    "db:checks": "tsx phase1-backend/tests/db-checks.integration.mjs",
     "ps1:test": "tsx phase1-backend/tests/ps1.platform-staff.integration.mjs",
diff --git a/phase1-backend/tests/contract.list-envelope.integration.mjs b/phase1-backend/tests/contract.list-envelope.integration.mjs
index bf8dc5d..d71b3d9 100644
--- a/phase1-backend/tests/contract.list-envelope.integration.mjs
+++ b/phase1-backend/tests/contract.list-envelope.integration.mjs
@@ -287,3 +287,3 @@ try {
         totalIqd: 7500,
-        paymentStatus: "pending",
+        paymentStatus: "unpaid",
         source: "storefront",
@@ -557,3 +557,3 @@ try {
          VALUES (gen_random_uuid(), $1::uuid, $2, 'new', $3, $4, 'Baghdad', 'شارع التزامن',
-           5000, 2500, 7500, 'pending', 'storefront', $5::timestamptz)`,
+           5000, 2500, 7500, 'unpaid', 'storefront', $5::timestamptz)`,
         [
diff --git a/phase1-backend/tests/db-checks.integration.mjs b/phase1-backend/tests/db-checks.integration.mjs
new file mode 100644
index 0000000..3d9dce2
--- /dev/null
+++ b/phase1-backend/tests/db-checks.integration.mjs
@@ -0,0 +1,105 @@
+/**
+ * Review batch 11 — the money and state columns refuse what the code never writes.
+ *
+ * A ledger line holds magnitudes (its type says which way the money goes, and the table is
+ * append-only, so a wrong line stays); an instalment fee is added to a price; an order's
+ * payment status is one of six words. Each had no CHECK. This test writes the forbidden value inside a
+ * transaction that is rolled back, and expects the database to refuse it — then asks the data
+ * that no existing row breaks a check (they are NOT VALID, so old rows are never re-read).
+ */
+import assert from "node:assert/strict";
+import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";
+
+assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
+const { prisma } = await import("../src/db/prisma.ts");
+
+const ROLLBACK = new Error("rollback");
+// Rows of its own, so the test never depends on what other suites left: a merchant with a store
+// and an order — written and rolled back with each probe.
+const tag = `dbchecks${Date.now()}`;
+const [merchant, store, order] = ["a1", "b1", "c1"].map(
+  (end) => `00000000-0000-4000-8000-0000000001${end}`
+);
+const SETUP = [
+  `INSERT INTO merchants (id, email, password_hash, business_name)
+     VALUES ('${merchant}', '${tag}@example.test', 'x', 'probe')`,
+  `INSERT INTO stores (id, merchant_id, name, slug, default_subdomain)
+     VALUES ('${store}', '${merchant}', 'a', '${tag}', '${tag}')`,
+  `INSERT INTO store_orders (id, store_id, order_number, status, customer_name, total_iqd)
+     VALUES ('${order}', '${store}', '${tag}', 'new', 'probe', 0)`,
+];
+
+/** Runs `sql` after SETUP in a rolled-back transaction: the database's refusal, or null. */
+async function refusal(sql) {
+  try {
+    await prisma.$transaction(async (tx) => {
+      for (const step of SETUP) await tx.$executeRawUnsafe(step);
+      assert.equal(await tx.$executeRawUnsafe(sql), 1, `a row to write: ${sql}`);
+      throw ROLLBACK;
+    });
+  } catch (error) {
+    if (error === ROLLBACK) return null;
+    return String(error.message);
+  }
+  return null;
+}
+
+const ledgerLine = (amounts) => `INSERT INTO ledger_entries (store_id, order_id, entry_type,
+    subtotal_iqd, delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
+  VALUES ('${store}', '${order}', 'order_completed', ${amounts}, 0, 'probe')`;
+
+const cases = [
+  ["a ledger line with a negative subtotal", ledgerLine("-1000, 0, 0"), "ledger_entries_amounts"],
+  ["a ledger line with a negative delivery fee", ledgerLine("0, -1, 0"), "ledger_entries_amounts"],
+  [
+    "a ledger line with a negative commission",
+    ledgerLine("1000, 0, -50"),
+    "ledger_entries_amounts",
+  ],
+  [
+    "an order whose payment status is a word the code never writes",
+    `UPDATE store_orders SET payment_status = 'pending' WHERE id = '${order}'`,
+    "store_orders_payment_status_known",
+  ],
+];
+// An instalment payment needs a whole checkout to exist; where one does, it is tried too — the
+// catalog check below holds the constraint either way.
+const [{ payments }] = await prisma.$queryRaw`
+  SELECT count(*)::int AS payments FROM market_payments`;
+if (payments > 0)
+  cases.push([
+    "an instalment plan with a negative fee",
+    `UPDATE market_payments SET fee_iqd = -1 WHERE id = (SELECT id FROM market_payments LIMIT 1)`,
+    "market_payments_fee_nonnegative",
+  ]);
+
+const taken = [];
+for (const [what, sql, constraint] of cases) {
+  const refused = await refusal(sql);
+  if (!refused?.includes(constraint)) taken.push(`${what} — ${refused ?? "accepted"}`);
+}
+assert.deepEqual(taken, [], `Written although the code never writes it:\n  ${taken.join("\n  ")}`);
+
+// The catalog: the three checks exist, whatever rows this database happens to hold.
+const CHECKS = [
+  "ledger_entries_amounts_nonnegative",
+  "market_payments_fee_nonnegative",
+  "store_orders_payment_status_known",
+];
+const present = await prisma.$queryRaw`
+  SELECT conname::text AS name FROM pg_constraint WHERE contype = 'c' AND conname = ANY(${CHECKS})`;
+assert.deepEqual(present.map((row) => row.name).sort(), [...CHECKS].sort(), "the checks exist");
+
+// The data: no existing row breaks one (the checks are NOT VALID).
+const [broken] = await prisma.$queryRaw`
+  SELECT
+    (SELECT count(*) FROM ledger_entries
+      WHERE subtotal_iqd < 0 OR delivery_fee_iqd < 0 OR commission_iqd < 0)::int AS ledger,
+    (SELECT count(*) FROM market_payments WHERE fee_iqd < 0)::int AS fees,
+    (SELECT count(*) FROM store_orders
+      WHERE payment_status NOT IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments',
+                                 'paid', 'refunded'))::int AS orders`;
+assert.deepEqual(broken, { ledger: 0, fees: 0, orders: 0 }, "no row breaks a check");
+
+console.log(JSON.stringify({ suite: "db-checks", status: "passed", tried: cases.length }));
+await prisma.$disconnect();
diff --git a/phase1-backend/tests/delivery-cod.integration.mjs b/phase1-backend/tests/delivery-cod.integration.mjs
index b329838..5a2f4df 100644
--- a/phase1-backend/tests/delivery-cod.integration.mjs
+++ b/phase1-backend/tests/delivery-cod.integration.mjs
@@ -135,3 +135,3 @@ try {
         totalIqd: 45000,
-        paymentStatus: "pending",
+        paymentStatus: "unpaid",
         source: "storefront",
diff --git a/prisma/migrations/20261129090000_money_and_state_checks/migration.sql b/prisma/migrations/20261129090000_money_and_state_checks/migration.sql
new file mode 100644
index 0000000..4167326
--- /dev/null
+++ b/prisma/migrations/20261129090000_money_and_state_checks/migration.sql
@@ -0,0 +1,28 @@
+-- Review batch 11: the money and state columns that had no CHECK.
+--
+--   - ledger_entries.subtotal_iqd / delivery_fee_iqd / commission_iqd: a ledger line holds
+--     MAGNITUDES — its `entry_type` says which way the money moves (a return copies the
+--     completion's amounts and subtracts them). A negative amount would be subtracted twice, and
+--     the line can never be corrected: the table is append-only. Its two discount columns
+--     already refuse a negative; these three did not.
+--   - market_payments.fee_iqd: the lender's fee on an instalment plan, added to the price.
+--   - store_orders.payment_status: free text; the code writes six values (checkout's
+--     `initialPaymentStatus`, the card and refund paths) and the dashboard labels the same six.
+--
+-- NOT VALID: the checks bind every new write; an old row is not re-read, so a production row
+-- that broke one cannot block the deploy (a ledger line could not be fixed anyway). The test
+-- asks the data that no row breaks one.
+--
+-- Guarded by phase1-backend/tests/db-checks.integration.mjs.
+
+ALTER TABLE ledger_entries
+  ADD CONSTRAINT ledger_entries_amounts_nonnegative
+  CHECK (subtotal_iqd >= 0 AND delivery_fee_iqd >= 0 AND commission_iqd >= 0) NOT VALID;
+
+ALTER TABLE market_payments
+  ADD CONSTRAINT market_payments_fee_nonnegative CHECK (fee_iqd >= 0) NOT VALID;
+
+ALTER TABLE store_orders
+  ADD CONSTRAINT store_orders_payment_status_known
+  CHECK (payment_status IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments', 'paid',
+                            'refunded')) NOT VALID;
```

</details>

