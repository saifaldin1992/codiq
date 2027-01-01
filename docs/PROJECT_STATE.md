# حالة مشروع CODIQ

**آخر تحديث:** 2027-01-01 · منصّة جديدة لم تُنشر بعد (ق-253) · النشر ينتظر خطّة Cloudflare المدفوعة (ق-268) · لا فرع `release` بعد

> **لماذا أُعيدت كتابة هذه الوثيقة بالكامل.** نسختها السابقة مؤرَّخة 2026-08-29 وكانت
> تكذب في اثني عشر موضعاً: «١٧ هجرة» بينما العدد ٥٨، و«أربع هويات» بينما هي خمس،
> و«المرحلة 19 هي التالي» بينما 19 مغلقة، و«SMTP غير مضبوط» بينما ضُبط، و«فحص
> المتصفح غير حاجب» بينما صار حاجباً. وهذا هو **نمط هذه الجلسة نفسه**: أداةٌ تطمئن
> بلا أن تعمل. وثيقةُ حالةٍ منحرفة أخطر من غيابها، لأن من يقرؤها يبني عليها.
>
> **قاعدة مستخلصة:** كل رقمٍ هنا يُعدّ من المستودع أو من البيئة الحيّة عند التحديث،
> لا يُنسخ من النسخة السابقة.

**القرارات** مسجَّلة مرّة واحدة بمعرّف ثابت في [`DECISIONS_LEDGER.md`](./DECISIONS_LEDGER.md) — آخرها **ق-581**. هذه الوثيقة تحمل **الحالة التشغيلية** لا القرارات.

**الجاهزيّة للإطلاق** في [`review/platform-review-2-launch.md`](./review/platform-review-2-launch.md) — بأدلّتها المقاسة.

**ما يُعمل الآن:** ترتيب العمل من ملف المالك وحده، وهو غير موجود في المستودع. اسأل المالك عنه قبل أن تبدأ.

**الوثائق الرئيسيّة** (ق-248) في [`master/`](./master/): `00` التقنية الملزمة · `01` السياق · `02` البنية · `03` خارطة الطريق (المراحل ونطاقاتها) · `06` سجلّ البرومتات.

---

## المُنجز

**المراحل 1 → 20 كاملة**، بأجزائها الأربعة (البحث العربي · عقد القوائم · الفهارس · OpenAPI و`/api/v1`). والمنصّة **لم تُنشر بعد** — منصّة جديدة على Cloudflare + Neon (ق-253، ق-571) الاحتياطية.

| الحزمة | الحالة |
|---|---|
| تدليل الزبون | **CD-1 · CD-2 · CD-3 · CD-5 ✅** (التتبّع والتقييمات وبوابة الإرجاع والولاء) · CD-4 التوصيات ✅ |
| تدليل التاجر | **MD-1 · MD-3 · MD-6 ✅** · MD-2 الطباعة · MD-4 المشاركة · MD-5 المحفظة · MD-7 التقرير الشهري — بقيّتها معلَّقة |
| فجوات المنصة | PG-1 · PG-2 · PG-3 · **PG-6 (البحث العربي، ق-144)** ✅ · **PG-9 مؤجّلة بقرار المالك (ق-120)** ويحجب غيابها أي بوابة دفع |
| الرسائل وخدمة الزبائن | **ر-أ · ر-ب · ر-ج · ر-د ✅** (ق-262→ق-266): المتجر والزبون، Codiq والتجّار، البثّ والإبلاغ والتصعيد، غرف الفرق — على نهج خدمة عملاء سامسونغ؛ المساعد الذكيّ مطفأ ومؤجَّل (ق-267). التقرير في [`MESSAGING_REPORT.md`](./MESSAGING_REPORT.md) · مفتاح `messages_by_whatsapp` (مطفأ) يحوّل رسائل الزبون والمتجر إلى واتساب عند الحاجة (ق-553) |
| دراسة أفكار المالك (2026-12) | **الموجات ١ و٢ و٣ و٥ و٦ مبنيّة** — ٤٥ من ٦٨ ميزة جديدة و٨ من ١٥ تحسيناً، وما بقي مصنَّف (مؤجّل بقرار، ينتظر طرفاً ثالثاً، قابل للبناء) في [`IDEAS_STUDY_2026-12.md`](./IDEAS_STUDY_2026-12.md) §٧ |
| حزم مستقلة | POS بلا شبكة (ق-142) · طاقم المنصة (ق-143) · فحص المرتجعات (ق-140) · واتساب اليدوي (ق-139) · استعادة كلمة السرّ (PR-1) |
| إعادة بناء المتجر واللوحة (2026-09-10) | **ق-198 → ق-209، في `main`:** «واجهة المتجر» شاشةً وحمولةً عامّةً واحدة وحارساً · الشراء كضيف · سكك الرئيسية · مفاتيح الدفع · عدّاد الزيارات ومجمّع الرئيسية · المتجر بهيكل ماتش واللوحة بترتيب ويل بهويّة Codiq · وثلاثة عيوب بريدٍ من الجولة الثالثة (ق-206/207/208). الخطّة والتقرير في [`STOREFRONT_DASHBOARD_REBUILD_PLAN.md`](history/STOREFRONT_DASHBOARD_REBUILD_PLAN.md). |
| تدقيق المراحل ومعالجته (2026-09-10) | **ق-210 → ق-231، في `main`:** تقريرا تدقيق المراحل 1→5 و6→10 ([`AUDIT_REPORT_PHASES_1-5.md`](./AUDIT_REPORT_PHASES_1-5.md) · [`AUDIT_REPORT_PHASES_6-10.md`](./AUDIT_REPORT_PHASES_6-10.md)) — **وكلّ ما فيهما بخطورة «عالية» مغلق**: بريد الموظّف يُطلَق حين لا يوظّفه متجر (ق-227) · الربط الصامت لهويّة قائمة (ق-228) · إيقاف تاجرٍ معتمَد (ق-225) · مسبار جلسة لوحة التاجر (ق-226) · كلمة مرور المزوِّد تفتح باباً واحداً (ق-218). ومعها توصيات «الساعات»: `Sec-Fetch-Site` حين يغيب `Origin` (ق-229) · `no-store` لكلّ جوابٍ يحمل هويّة (ق-230) · حدٌّ أدنى لطول مفتاح الجلسات (ق-231) · وإغلاق باب الاستيلاء على المتسوّق برقم هاتفه — وهو أوّل ما سلّمه تدقيق المراحل 11→20 (ق-232). |
| خطّة المالك (2026-12) | **ق-515 → ق-581:** رموز الهاتف ورصيدها · الكاشير كاملاً (الماسح والوصل والإرجاع وإغلاق اليوم) · شروط الطلب والتوصيل المجاني والاستلام من المحل · صفحة المنتج وجداول المنتجات والمخزون والجرد · مراقبة المنصّة · الباقات الأربع (ق-558) · السوق يفتحه المالك بضغطة (ق-564) · «أقرب نقطة دالة» (ق-565) · إشعار الطلب على هاتف التاجر (ق-566) · القاعدة على Neon (ق-571) · ساعة المهام خارج الخادم (ق-574) · الشراء في الزحمة وإشعارات العروض (ق-580، ق-581). بمزوّد تجريبي وحده، وينتظر الحسابات: الدفع بالبطاقة (ق-550) وواتساب التلقائي (ق-551) والنسخة خارج Cloudflare (ق-579) |

## المحاور الفنية

| المحور | الحالة الحالية |
|---|---|
| قاعدة البيانات | PostgreSQL 17 على Neon مع Prisma · **٢٧٩ هجرة** في المستودع — آخرها `20261231999720_q581_offers_finished` و`20261231999719_q580_order_events_by_order` و`20261231999718_q576_mail_returned` و`20261231999717_q574_job_runs` و`20261231999716_q573_names_the_platform_keeps` و`20261231999715_q570_meta_purchases` و`20261231999714_q569_ads_catalog` و`20261231999712_q568_webhook_lost` و`20261231999711_q566_merchant_order_push` و`20261231999710_q565_landmark` و`20261231999700_q564_market_ready` و`20261231999690_q563_reply_order` و`20261231999680_q562_idle_stores` و`20261231999670_q561_first_offer` و`20261231999660_q560_till_month` و`20261231999650_q559_what_stays` و`20261231999640_q558_four_plans` و`20261231999630_q553_messages_by_whatsapp` و`20261231999620_q552_whatsapp_ready_messages` و`20261231999610_q551_outbox_whatsapp` و`20261231999600_q550_store_card_payments` و`20261231999590_q546_customers_exported` و`q543_cart_line_per_choice` و`q540_start_gift` و`q539_social_pixels` و`q538_brand_agency` و`q537_product_numbers` و`q536_pinned_products` و`q534_count_store` و`q532_costs_permission` و`q531_product_words` و`q527_platform_watch` و`q526_order_terms` و`q524_free_delivery_from` و`q523_till_day` و`q522_till_return` و`q521_till_receipt` و`q519_customer_sign_in` و`q518_number_recovery` و `q516_message_credit` و`q515_phone_codes` و`q514_partner_refunding` و`q511_features_stopping` و`q510_registration_decided` و`q509_store_app_icon` و`q508_platform_identity` و`q505_trust_and_privacy` و`q504_month_nearly_full` و`q503_plan_limits` و`name_in_arabic` و`plain_service_words` و`marketing_choice` و`exchange_stock` و`heard_from_the_first_day` و`delivery_from_the_first_day` و`order_contact_marks` و`short_order_numbers` و`order_form_in_new_stores` و`customers_and_payments_checked` و`identity_answered_in_time` و`setting_changes_logged` و`codes_owed` و`mail_retried_a_day` و`customer_erasure` و`store_domains` (النطاق لمن أثبته) و`receipt_code` و`account_protection` و`platform_names_and_suspension` و`renewal_terms` و`courier_cash_marks` و`partner_link_claims` و`lender_owed` و`subscription_payments` و`merchant_account` و`cash_goes_to_the_merchant` و`subscription_dates` و`forgotten_in_records` و`search_kurdish_keyboard` و`governorates_one_table` و`customer_reliability` و`return_reasons` و`plan_switches_developer` و`store_domains` و`store_webhooks` و`push_broadcasts` و`store_api_keys` و`deal_slot_push_announced` و`push_subscriptions` و`web_vital_samples` و`return_kind_window` و`customer_birth_date` و`signup_survey` و`variant_quantity_note` و`onboarding_share` و`store_couriers` و`collection_menu_link` و`digital_products` و`preorder_cap` و`order_thanks` و`snap_pixel` و`review_photos` و`delivery_days` و`store_theme` و`platform_testimonials` و`plan_switches` و`platform_brands` و`store_identity` و`product_bundles` و`product_landing` و`manual_orders` و`merchant_received_payment` و`coupon_campaign_tag` و`store_late_order_days` و`product_scheduled_sale` و`store_brands` و`coupon_customer_group` و`store_custom_roles` و`variant_swatch` و`invoice_settings` و`customer_groups` و`delivery_stage_choice` و`order_tracking_lookup` و`variant_costs` و`merchant_totp` و`store_trust_badges` و`plan_ladder` و`market_commission` و`store_search_indexing` و`merchant_team_invitations` و`product_preview_links` و`product_publication` و`store_collections` و`shipments` و`customer_identities` و`merchant_memberships` و`subscription_billing_mail` و`subscription_billing` و`messaging_assistant_model` و`messaging_team_rooms` و`messaging_platform_desk` و`messaging_service_desk` و`messaging_store_customer` و`market_password_sign_in` و`staff_invitations` و`legal_documents` (تُطبَّق مع النشر التالي)، وقبلها `pos_price_deviations` و`support_ticket_audit` و`platform_coupon_audit` و`ledger_entries_cursor_precision` وما قبلها مطبّق على مشروع Supabase‏ `codiq` (ق-253، ق-258) |
| الهويات | **خمس هويات جلسات منفصلة**: `platform_owner` · `platform_staff` · `merchant` · `staff` · `customer` — وكل تبديل هوية يسقط إلى الزبون بصمت |
| الخلفية | Express REST تحت `/api` · طبقة HTTP مفكَّكة إلى وحدات `routes/` · تسجيل مُهيكل بمعرّف ارتباط (D-41) · outbox بعامل مستقل بـrespawn تلقائي |
| العزل | `requireStoreActor` و`requireMerchantStore` و`requireStorefrontCustomer` · قراءة مُنطّقة ثم 404 لكل IDOR · التعطيل وتغيير الدور يقطعان الجلسة فوراً |
| المالية | قيد عمولة داخل معاملة الإتمام بلقطة الخطة، **على المجموع بعد الكوبون** — والنقاط لا تقلّصه (**ق-145**) · عكس تلقائي داخل نافذة ١٥ يوماً · دفتر append-only محمي بالقاعدة |
| الولاء | **النقطة تحمل قيمتها لحظة اكتسابها** (ق-146) — صرفٌ بالأقدم أولاً واستردادٌ بالأحدث |
| البحث | `codiq_ar_normalize_v2` **في القاعدة** بأعمدة مولَّدة وفهارس GIN (ق-144) · مرآة TypeScript للكاشير وحده يحرسها `search:mirror` |
| staging | لم يُنشر بعد. ينشر من **`main`** بعد نجاح CI عليه، إلى Worker‏ `codiq-staging` وقاعدته وحده على Neon (ق-259، ق-571) |
| production | لم يُنشر بعد. ينشر من **`release`** (ق-134) حين يوافق المالك (دمج `main` فيه)، إلى Worker‏ `codiq` وقاعدته وحده على Neon (ق-259، ق-571) |
| CI | `ci / integration` و`ci / browser acceptance` و`ci / container image` **حاجبة** · الفحص الحيّ (`ci / live healthcheck`) استطلاعيّ غير حاجب ويتخطّى ما دام لا شيء منشوراً |
| الحرّاس | `theme` · `tone` · `ui` · `validation` · `perf` · `sw` · `csrf` · `headers` · `logging` · `ledger:sign` · `search:mirror` · `password:unit` · وحارس تسريب PG-2 |

## الحالة التشغيليّة

**لا شيء منشور بعد.** المنصّة جديدة ومنفصلة كلّياً عن أيّ نشر سابق (ق-253): قاعدة فارغة، ومفاتيح جديدة، ونطاق جديد
يُختار لاحقاً. خطوات الإطلاق في [`DEPLOY_NEON_CLOUDFLARE.md`](./DEPLOY_NEON_CLOUDFLARE.md)، والتعافي في
[`DISASTER_RECOVERY.md`](./DISASTER_RECOVERY.md)، وما يمنع الإطلاق الكامل في [`review/platform-review-2-launch.md`](./review/platform-review-2-launch.md).

## شرط الانتقال

لا تبدأ مرحلة لاحقة قبل طلب دمجٍ وبواباتٍ خضراء. ولا شيء يُنشر وحده: التجريبيّة والرئيسيّة بضغطة المالك (ق-450)، والرئيسيّة من `release` وحده بعد دمج `main` فيه بقراره (ق-134).
