# سجلّ الدفعة ١١ — قاعدة البيانات

النطاق (الخطّة §٣، الدفعة ١١): `prisma/schema.prisma` و`prisma/migrations/**` — القيود والفهارس والمفاتيح. الإصلاح هجرة جديدة، لا تعديل هجرة قديمة طُبِّقت.

الطريقة: يُقرأ كلّ ملفّ، ثمّ يُسأل كتالوج Postgres نفسه بعد تطبيق الهجرات كلّها على قاعدة فارغة — ما يعمل فعلاً، لا ما يقوله المخطّط.

| الملفّ | الأسطر | قُرئ في | النتائج |
|---|---|---|---|
| `prisma/schema.prisma` | 2824 | — | قيد القراءة |
| `prisma/migrations/20260816193500_phase1_identity_foundation/migration.sql` | 164 | — | قيد القراءة |
| `prisma/migrations/20260816203000_merchant_store_session_boundary/migration.sql` | 27 | — | قيد القراءة |
| `prisma/migrations/20260816211500_store_scoped_catalog_and_orders/migration.sql` | 37 | — | قيد القراءة |
| `prisma/migrations/20260817093000_store_scoped_product_management/migration.sql` | 81 | — | قيد القراءة |
| `prisma/migrations/20260817201500_order_lifecycle_8a/migration.sql` | 67 | — | قيد القراءة |
| `prisma/migrations/20260818011500_storefront_customer_carts_reservations_9a/migration.sql` | 115 | — | قيد القراءة |
| `prisma/migrations/20260818020000_storefront_rate_limits_9a/migration.sql` | 10 | — | قيد القراءة |
| `prisma/migrations/20260824154500_phase14_staff_permissions_navigation/migration.sql` | 120 | — | قيد القراءة |
| `prisma/migrations/20260824160000_phase14_staff_order_actor/migration.sql` | 13 | — | قيد القراءة |
| `prisma/migrations/20260825120000_phase15_notification_outbox/migration.sql` | 36 | — | قيد القراءة |
| `prisma/migrations/20260825150000_phase16_plans_entitlements/migration.sql` | 82 | — | قيد القراءة |
| `prisma/migrations/20260825190000_phase17_finance_domains_registration/migration.sql` | 79 | — | قيد القراءة |
| `prisma/migrations/20260826120000_phase20a_product_variants/migration.sql` | 138 | — | قيد القراءة |
| `prisma/migrations/20260826150000_category_hierarchy/migration.sql` | 77 | — | قيد القراءة |
| `prisma/migrations/20260826180000_plans_management_upgrade_requests/migration.sql` | 25 | — | قيد القراءة |
| `prisma/migrations/20260826213000_phase20b1_coupons_prescriptions/migration.sql` | 124 | — | قيد القراءة |
| `prisma/migrations/20260826233000_phase20b2_abandoned_carts/migration.sql` | 12 | — | قيد القراءة |
| `prisma/migrations/20260827090000_phase20b3_marketing_pixels/migration.sql` | 16 | — | قيد القراءة |
| `prisma/migrations/20260827120000_md1_merchant_delight/migration.sql` | 85 | — | قيد القراءة |
| `prisma/migrations/20260827130000_cd1_customer_delight/migration.sql` | 15 | — | قيد القراءة |
| `prisma/migrations/20260827160000_keyset_pagination_indexes/migration.sql` | 19 | — | قيد القراءة |
| `prisma/migrations/20260827170000_plan_recommendation_flag/migration.sql` | 21 | — | قيد القراءة |
| `prisma/migrations/20260827190000_md1_search_and_tag_indexes/migration.sql` | 45 | — | قيد القراءة |
| `prisma/migrations/20260827200000_pg3_messaging_compliance/migration.sql` | 89 | — | قيد القراءة |
| `prisma/migrations/20260827210000_pg3_review_fixes/migration.sql` | 27 | — | قيد القراءة |
| `prisma/migrations/20260828090000_pg2a_inventory_movement_rescue/migration.sql` | 119 | — | قيد القراءة |
| `prisma/migrations/20260828090100_pg2b_store_audit_events/migration.sql` | 56 | — | قيد القراءة |
| `prisma/migrations/20260828090200_pg2c_soft_delete_trash/migration.sql` | 152 | — | قيد القراءة |
| `prisma/migrations/20260828090300_pg2d_trash_permissions/migration.sql` | 32 | — | قيد القراءة |
| `prisma/migrations/20260829090000_p27_12_merchant_identity_contact/migration.sql` | 64 | — | قيد القراءة |
| `prisma/migrations/20260830090000_pg5_customer_order_note/migration.sql` | 19 | — | قيد القراءة |
| `prisma/migrations/20260830100000_pg8_merchant_onboarding/migration.sql` | 31 | — | قيد القراءة |
| `prisma/migrations/20260830110000_md6_store_verification/migration.sql` | 45 | — | قيد القراءة |
| `prisma/migrations/20260830110100_md6_audit_verification_events/migration.sql` | 24 | — | قيد القراءة |
| `prisma/migrations/20260830120000_md3_smart_messages/migration.sql` | 31 | — | قيد القراءة |
| `prisma/migrations/20260830130000_cd2_reviews_wishlist/migration.sql` | 138 | — | قيد القراءة |
| `prisma/migrations/20260830140000_cd3_return_requests/migration.sql` | 85 | — | قيد القراءة |
| `prisma/migrations/20260830150000_cd5_loyalty_points/migration.sql` | 111 | — | قيد القراءة |
| `prisma/migrations/20260831090000_phase19_session_devices/migration.sql` | 47 | — | قيد القراءة |
| `prisma/migrations/20260831100000_phase19_owner_totp/migration.sql` | 61 | — | قيد القراءة |
| `prisma/migrations/20260831200000_pos_foundation/migration.sql` | 174 | — | قيد القراءة |
| `prisma/migrations/20260901200000_wa1_manual_whatsapp/migration.sql` | 31 | — | قيد القراءة |
| `prisma/migrations/20260902090000_ri1_return_inspection/migration.sql` | 42 | — | قيد القراءة |
| `prisma/migrations/20260902200000_pos_offline_sold_at/migration.sql` | 32 | — | قيد القراءة |
| `prisma/migrations/20260903090000_phase19b_platform_staff/migration.sql` | 169 | — | قيد القراءة |
| `prisma/migrations/20260903120000_ps1_removed_staff_email_release/migration.sql` | 62 | — | قيد القراءة |
| `prisma/migrations/20260904090000_pg6_arabic_search/migration.sql` | 260 | — | قيد القراءة |
| `prisma/migrations/20260904100000_d46_reservation_expiry/migration.sql` | 89 | — | قيد القراءة |
| `prisma/migrations/20260904140000_phase19d_secrets_at_rest/migration.sql` | 63 | — | قيد القراءة |
| `prisma/migrations/20260904140000_rt_money_ledger_loyalty/migration.sql` | 42 | — | قيد القراءة |
| `prisma/migrations/20260904141000_rt_money_loyalty_rate_solvency/migration.sql` | 23 | — | قيد القراءة |
| `prisma/migrations/20260904142000_rt_money_settlement_no_overlap/migration.sql` | 43 | — | قيد القراءة |
| `prisma/migrations/20260904200000_pc1_platform_contact_settings/migration.sql` | 40 | — | قيد القراءة |
| `prisma/migrations/20260904210000_loy1_loyalty_value_at_earn/migration.sql` | 94 | — | قيد القراءة |
| `prisma/migrations/20260905090000_rt_reserved_store_slugs/migration.sql` | 90 | — | قيد القراءة |
| `prisma/migrations/20260905100000_rt_operational_message_caps/migration.sql` | 35 | — | قيد القراءة |
| `prisma/migrations/20260905110000_rt_abandoned_cart_notified_stamp/migration.sql` | 41 | — | قيد القراءة |
| `prisma/migrations/20260905120000_pr1_password_recovery/migration.sql` | 150 | — | قيد القراءة |
| `prisma/migrations/20260905140000_perf_keyset_indexes/migration.sql` | 162 | — | قيد القراءة |
| `prisma/migrations/20260908120000_q176_inventory_movements_keyset/migration.sql` | 7 | — | قيد القراءة |
| `prisma/migrations/20260908130000_q177_return_inspections_keyset/migration.sql` | 4 | — | قيد القراءة |
| `prisma/migrations/20260908140000_q179_customer_block_audit/migration.sql` | 15 | — | قيد القراءة |
| `prisma/migrations/20260908150000_q182_complaints_webhook/migration.sql` | 8 | — | قيد القراءة |
| `prisma/migrations/20260909100000_q185_outbox_dedupe_no_store/migration.sql` | 25 | — | قيد القراءة |
| `prisma/migrations/20260909110000_q186_trial_ending_reminder/migration.sql` | 37 | — | قيد القراءة |
| `prisma/migrations/20260909130000_q188_platform_health_alerts/migration.sql` | 24 | — | قيد القراءة |
| `prisma/migrations/20260910120000_q198_store_banners/migration.sql` | 43 | — | قيد القراءة |
| `prisma/migrations/20260910150000_q199_storefront_identity/migration.sql` | 79 | — | قيد القراءة |
| `prisma/migrations/20260910160000_q201_guest_checkout/migration.sql` | 23 | — | قيد القراءة |
| `prisma/migrations/20260910170000_q209_payment_method_switches/migration.sql` | 36 | — | قيد القراءة |
| `prisma/migrations/20260910180000_q202_store_traffic/migration.sql` | 38 | — | قيد القراءة |
| `prisma/migrations/20260910190000_q210_banner_placement/migration.sql` | 29 | — | قيد القراءة |
| `prisma/migrations/20260910200000_q211_store_pages_and_socials/migration.sql` | 37 | — | قيد القراءة |
| `prisma/migrations/20260910210000_q218_provisioner_password/migration.sql` | 26 | — | قيد القراءة |
| `prisma/migrations/20260910220000_q225_merchant_suspension/migration.sql` | 23 | — | قيد القراءة |
| `prisma/migrations/20260910230000_q227_staff_email_release/migration.sql` | 86 | — | قيد القراءة |
| `prisma/migrations/20260911140000_q233_settlement_contiguity/migration.sql` | 87 | — | قيد القراءة |
| `prisma/migrations/20260913120000_q238_product_image_variants/migration.sql` | 21 | — | قيد القراءة |
| `prisma/migrations/20260914090000_q242_keyset_cursor_precision/migration.sql` | 56 | — | قيد القراءة |
| `prisma/migrations/20260914150000_q244_customers_manage_permission/migration.sql` | 31 | — | قيد القراءة |
| `prisma/migrations/20260914180000_q246_delivery_and_cod_cash/migration.sql` | 51 | — | قيد القراءة |
| `prisma/migrations/20260915120000_q249_services_and_availability/migration.sql` | 236 | — | قيد القراءة |
| `prisma/migrations/20260916090000_q250_maintenance_and_incidents/migration.sql` | 146 | — | قيد القراءة |
| `prisma/migrations/20260916150000_q251_config_hierarchy/migration.sql` | 52 | — | قيد القراءة |
| `prisma/migrations/20261120120000_rv1_staff_provisioned_password/migration.sql` | 19 | — | قيد القراءة |
| `prisma/migrations/20261120130000_rv2_settlement_net_payout/migration.sql` | 18 | — | قيد القراءة |
| `prisma/migrations/20261120140000_p30a_plan_versions/migration.sql` | 96 | — | قيد القراءة |
| `prisma/migrations/20261121090000_m0_market_foundation/migration.sql` | 93 | — | قيد القراءة |
| `prisma/migrations/20261121100000_m1_market_stores/migration.sql` | 61 | — | قيد القراءة |
| `prisma/migrations/20261121110000_m2_market_catalog/migration.sql` | 133 | — | قيد القراءة |
| `prisma/migrations/20261121120000_m3_market_home/migration.sql` | 117 | — | قيد القراءة |
| `prisma/migrations/20261121130000_m4_shoppers/migration.sql` | 98 | — | قيد القراءة |
| `prisma/migrations/20261121140000_m5_market_cart/migration.sql` | 61 | — | قيد القراءة |
| `prisma/migrations/20261121150000_m6_after_sales/migration.sql` | 58 | — | قيد القراءة |
| `prisma/migrations/20261121160000_m7_market_help/migration.sql` | 123 | — | قيد القراءة |
| `prisma/migrations/20261121170000_m7_support_tickets/migration.sql` | 60 | — | قيد القراءة |
| `prisma/migrations/20261121180000_m8_campaigns/migration.sql` | 87 | — | قيد القراءة |
| `prisma/migrations/20261121190000_m8_platform_rewards/migration.sql` | 87 | — | قيد القراءة |
| `prisma/migrations/20261121200000_m9_prize_wheel/migration.sql` | 101 | — | قيد القراءة |
| `prisma/migrations/20261121210000_m10_reels/migration.sql` | 53 | — | قيد القراءة |
| `prisma/migrations/20261121220000_m11_store_map/migration.sql` | 10 | — | قيد القراءة |
| `prisma/migrations/20261121230000_m12_image_search/migration.sql` | 25 | — | قيد القراءة |
| `prisma/migrations/20261122090000_m13_online_payments/migration.sql` | 66 | — | قيد القراءة |
| `prisma/migrations/20261122100000_m13_partner_app/migration.sql` | 58 | — | قيد القراءة |
| `prisma/migrations/20261123090000_maintenance_cancelled_notice/migration.sql` | 17 | — | قيد القراءة |
| `prisma/migrations/20261128090000_fk_lookup_indexes/migration.sql` | 22 | — | قيد القراءة |

## النتائج

### ق-١ — مفاتيح أجنبية بلا فهرس تبحث فيها حذوفات حقيقيّة

يفهرس Postgres الطرف المُشار إليه من المفتاح فقط. حذف الأب يبحث في الأبناء بأعمدة المفتاح — ليتتالى الحذف أو يُفرَّغ أو يُرفض — وبلا فهرس يبدأ بها يمسح الجدول كلّه، مرّة لكلّ صفّ محذوف. التطبيق يحذف حذفاً حقيقيّاً من أربعة جداول: المنتجات والأصناف (تفريغ سلّة المحذوفات)، والصور، وصفوف الإشعارات (مهمّة الاحتفاظ). أحد عشر مفتاحاً إليها بلا فهرس.

- القياس: `inventory_movements` بـ٣٠٠ ألف صفّ: ٢٫٣ ملّي ثانية لكلّ منتج محذوف، ٠٫٠٤ مع الفهرس. `inventory_reservations` بـ٣٠٠ ألف: ٢٢٫٩ ← ٠٫٠٦، وكلفة الكتابة ~٣ ميكروثانية للصفّ (هذا الجدول رُفض فهرسه من قبل لكلفة الكتابة؛ دُوِّن القياس في المخطّط).
- الإصلاح: الهجرة `20261128090000_fk_lookup_indexes` و`@@index` مطابقة في المخطّط.
- الاختبار: `fk-index.integration.mjs` (`pnpm fk:index`) — فشل بـ١١ مفتاحاً قبل الهجرة، ونجح بعدها.
### ق-٢ — مفتاح أجنبي يقبل صفّاً من متجر آخر

المفتاح من جدول متجر إلى جدول متجر آخر يتحقّق من أنّ الأب موجود، لا أنّه من المتجر نفسه: `ledger_entries.order_id` كان يقبل أيّ طلب. خمسة مفاتيح لها حارس (مُشغِّل)، وخمسة عشر بلا حارس — منها القيد الماليّ، والدفع، ورموز الدفع، والإشعارات، وتضمينات الصور.

- جُرِّب قبل الإصلاح: حركة مخزون تسمّي متغيّراً من متجر آخر قُبلت، وإشعار يسمّي طلب متجر آخر قُبل، وقيد ماليّ لمتجر يسمّي طلب متجر آخر قُبل (`INSERT 0 1`).
- البيانات الموجودة: لا صفّ يخالف متجر أبيه.
- الإصلاح: الهجرة `20261128100000_store_match_guards` — دالّة واحدة `codiq_guard_store_match(parent, column)` على نمط الحرّاس القديمة، ومُشغِّل لكلّ مفتاح من الخمسة عشر. لا يمسّ الصفوف القديمة، فلا يعطّل النشر.
- الاختبار: `fk-store.integration.mjs` (`pnpm fk:store`) — يسأل الكتالوج أنّ كلّ مفتاح مغلق، والبيانات أنّ لا صفّ يخالف، ويجرّب نسخة صفّ تسمّي أباً من متجر آخر، ومجسّاً للقيد الماليّ. فشل بخمسة عشر مفتاحاً قبل الهجرة، ونجح بعدها.

