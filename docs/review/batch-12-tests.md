# سجلّ الدفعة ١٢ — الاختبارات

النطاق (الخطّة §٣، الدفعة ١٢): `phase1-backend/tests/**` — هل يتحقّق كلّ اختبار ممّا يدّعيه؟ هل يترك حالةً تؤثّر في غيره؟

الطريقة، بثلاث أدوات لا بالقراءة وحدها:

1. **هل يُشغَّل أصلاً؟** حارس `ci-wiring` يتتبّع كلّ خطوة CI وسكربتاتها واستيراد الاختبارات بعضها بعضاً.
2. **هل يتحقّق ممّا يدّعيه؟** كسرٌ متعمَّد لسطر حرج واحد في كلّ مرّة (مال، مخزون، أمان، ترتيب المتاجر)، ثمّ تشغيل الاختبارات التي تذكره: إن نجحت والكود مكسور فالاختبار لا يتحقّق ممّا يدّعيه.
3. **هل يترك حالة؟** بصمة (md5) لجداول إعداد المنصّة المشتركة بعد كلّ خطوة CI: الخطوة التي تغيّر جدولاً مشتركاً ولا تعيده مرشّحة، وتُقرأ.

| الملفّ | الأسطر | قُرئ في | النتائج |
|---|---|---|---|
| `phase1-backend/tests/api-edge.integration.mjs` | 111 | — | قيد المراجعة |
| `phase1-backend/tests/apiv1.integration.mjs` | 284 | — | قيد المراجعة |
| `phase1-backend/tests/availability.integration.mjs` | 699 | — | قيد المراجعة |
| `phase1-backend/tests/availability.unit.mjs` | 305 | — | قيد المراجعة |
| `phase1-backend/tests/backup-recovery.guard.mjs` | 375 | — | قيد المراجعة |
| `phase1-backend/tests/baghdad-time.guard.mjs` | 100 | — | قيد المراجعة |
| `phase1-backend/tests/brand-name.guard.mjs` | 107 | — | قيد المراجعة |
| `phase1-backend/tests/capability-registry.guard.mjs` | 179 | — | قيد المراجعة |
| `phase1-backend/tests/category-hierarchy.integration.mjs` | 506 | — | قيد المراجعة |
| `phase1-backend/tests/cd1.integration.mjs` | 1011 | — | قيد المراجعة |
| `phase1-backend/tests/cd2.integration.mjs` | 977 | — | قيد المراجعة |
| `phase1-backend/tests/cd3.integration.mjs` | 432 | — | قيد المراجعة |
| `phase1-backend/tests/cd5.integration.mjs` | 934 | — | قيد المراجعة |
| `phase1-backend/tests/checkout-payload.guard.mjs` | 120 | — | قيد المراجعة |
| `phase1-backend/tests/ci-wiring.guard.mjs` | 59 | — | قيد المراجعة |
| `phase1-backend/tests/ci-workflow.guard.mjs` | 78 | — | قيد المراجعة |
| `phase1-backend/tests/client-ip.unit.mjs` | 99 | — | قيد المراجعة |
| `phase1-backend/tests/column-round-trip.guard.mjs` | 148 | — | قيد المراجعة |
| `phase1-backend/tests/complaints-webhook.integration.mjs` | 308 | — | قيد المراجعة |
| `phase1-backend/tests/compression.guard.mjs` | 187 | — | قيد المراجعة |
| `phase1-backend/tests/config.integration.mjs` | 483 | — | قيد المراجعة |
| `phase1-backend/tests/config.unit.mjs` | 201 | — | قيد المراجعة |
| `phase1-backend/tests/contract.list-envelope.integration.mjs` | 608 | — | قيد المراجعة |
| `phase1-backend/tests/cookie-secure-check.mjs` | 168 | — | قيد المراجعة |
| `phase1-backend/tests/copy-tone.guard.mjs` | 322 | — | قيد المراجعة |
| `phase1-backend/tests/csrf-origin.guard.mjs` | 87 | — | قيد المراجعة |
| `phase1-backend/tests/customer-block.integration.mjs` | 279 | — | قيد المراجعة |
| `phase1-backend/tests/database-url.unit.mjs` | 107 | — | قيد المراجعة |
| `phase1-backend/tests/delivery-cod.integration.mjs` | 480 | — | قيد المراجعة |
| `phase1-backend/tests/demo-mode.integration.mjs` | 717 | — | قيد المراجعة |
| `phase1-backend/tests/docs-freshness.guard.mjs` | 209 | — | قيد المراجعة |
| `phase1-backend/tests/domain-events.integration.mjs` | 167 | — | قيد المراجعة |
| `phase1-backend/tests/env-preflight.unit.mjs` | 433 | — | قيد المراجعة |
| `phase1-backend/tests/fk-index.integration.mjs` | 48 | — | قيد المراجعة |
| `phase1-backend/tests/fk-store.integration.mjs` | 130 | — | قيد المراجعة |
| `phase1-backend/tests/frozen-clock.guard.mjs` | 119 | — | قيد المراجعة |
| `phase1-backend/tests/governorates.unit.mjs` | 156 | — | قيد المراجعة |
| `phase1-backend/tests/graceful-shutdown.unit.mjs` | 238 | — | قيد المراجعة |
| `phase1-backend/tests/guest-checkout.integration.mjs` | 568 | — | قيد المراجعة |
| `phase1-backend/tests/http-mail.unit.mjs` | 226 | — | قيد المراجعة |
| `phase1-backend/tests/identity-boundary.unit.mjs` | 121 | — | قيد المراجعة |
| `phase1-backend/tests/image-embedding.unit.mjs` | 72 | — | قيد المراجعة |
| `phase1-backend/tests/image-upload-atomic.integration.mjs` | 204 | — | قيد المراجعة |
| `phase1-backend/tests/image-variants.unit.mjs` | 257 | — | قيد المراجعة |
| `phase1-backend/tests/inline-components.guard.mjs` | 52 | — | قيد المراجعة |
| `phase1-backend/tests/inventory-cas.integration.mjs` | 295 | — | قيد المراجعة |
| `phase1-backend/tests/inventory-movements.integration.mjs` | 267 | — | قيد المراجعة |
| `phase1-backend/tests/keys-rotation-check.mjs` | 315 | — | قيد المراجعة |
| `phase1-backend/tests/keyset-index.guard.mjs` | 469 | — | قيد المراجعة |
| `phase1-backend/tests/ledger-sign.guard.mjs` | 127 | — | قيد المراجعة |
| `phase1-backend/tests/list-cursor.unit.mjs` | 229 | — | قيد المراجعة |
| `phase1-backend/tests/list-envelope.guard.mjs` | 355 | — | قيد المراجعة |
| `phase1-backend/tests/logging.guard.mjs` | 530 | — | قيد المراجعة |
| `phase1-backend/tests/login-counter.guard.mjs` | 86 | — | قيد المراجعة |
| `phase1-backend/tests/logout-reachable.guard.mjs` | 98 | — | قيد المراجعة |
| `phase1-backend/tests/loyalty-mirror.guard.mjs` | 95 | — | قيد المراجعة |
| `phase1-backend/tests/mail-probe.unit.mjs` | 175 | — | قيد المراجعة |
| `phase1-backend/tests/maintenance.integration.mjs` | 931 | — | قيد المراجعة |
| `phase1-backend/tests/market-account.browser-acceptance.mjs` | 242 | — | قيد المراجعة |
| `phase1-backend/tests/market-account.integration.mjs` | 446 | — | قيد المراجعة |
| `phase1-backend/tests/market-campaigns.browser-acceptance.mjs` | 229 | — | قيد المراجعة |
| `phase1-backend/tests/market-campaigns.integration.mjs` | 568 | — | قيد المراجعة |
| `phase1-backend/tests/market-cart.browser-acceptance.mjs` | 274 | — | قيد المراجعة |
| `phase1-backend/tests/market-cart.integration.mjs` | 562 | — | قيد المراجعة |
| `phase1-backend/tests/market-catalog.browser-acceptance.mjs` | 224 | — | قيد المراجعة |
| `phase1-backend/tests/market-catalog.integration.mjs` | 621 | — | قيد المراجعة |
| `phase1-backend/tests/market-error-text.unit.mjs` | 35 | — | قيد المراجعة |
| `phase1-backend/tests/market-foundation.integration.mjs` | 183 | — | قيد المراجعة |
| `phase1-backend/tests/market-help.browser-acceptance.mjs` | 315 | — | قيد المراجعة |
| `phase1-backend/tests/market-help.integration.mjs` | 610 | — | قيد المراجعة |
| `phase1-backend/tests/market-home.browser-acceptance.mjs` | 240 | — | قيد المراجعة |
| `phase1-backend/tests/market-home.integration.mjs` | 549 | — | قيد المراجعة |
| `phase1-backend/tests/market-map.browser-acceptance.mjs` | 219 | — | قيد المراجعة |
| `phase1-backend/tests/market-map.integration.mjs` | 251 | — | قيد المراجعة |
| `phase1-backend/tests/market-orders.browser-acceptance.mjs` | 267 | — | قيد المراجعة |
| `phase1-backend/tests/market-orders.integration.mjs` | 545 | — | قيد المراجعة |
| `phase1-backend/tests/market-partner.browser-acceptance.mjs` | 209 | — | قيد المراجعة |
| `phase1-backend/tests/market-partner.integration.mjs` | 490 | — | قيد المراجعة |
| `phase1-backend/tests/market-payments.browser-acceptance.mjs` | 245 | — | قيد المراجعة |
| `phase1-backend/tests/market-payments.integration.mjs` | 636 | — | قيد المراجعة |
| `phase1-backend/tests/market-reels.browser-acceptance.mjs` | 300 | — | قيد المراجعة |
| `phase1-backend/tests/market-reels.integration.mjs` | 446 | — | قيد المراجعة |
| `phase1-backend/tests/market-rewards.browser-acceptance.mjs` | 269 | — | قيد المراجعة |
| `phase1-backend/tests/market-rewards.integration.mjs` | 505 | — | قيد المراجعة |
| `phase1-backend/tests/market-score.unit.mjs` | 172 | — | قيد المراجعة |
| `phase1-backend/tests/market-shell.browser-acceptance.mjs` | 143 | — | قيد المراجعة |
| `phase1-backend/tests/market-stores.browser-acceptance.mjs` | 269 | — | قيد المراجعة |
| `phase1-backend/tests/market-stores.integration.mjs` | 542 | — | قيد المراجعة |
| `phase1-backend/tests/market-support.browser-acceptance.mjs` | 344 | — | قيد المراجعة |
| `phase1-backend/tests/market-support.integration.mjs` | 541 | — | قيد المراجعة |
| `phase1-backend/tests/market-visual.browser-acceptance.mjs` | 291 | — | قيد المراجعة |
| `phase1-backend/tests/market-visual.integration.mjs` | 326 | — | قيد المراجعة |
| `phase1-backend/tests/market-wheel.browser-acceptance.mjs` | 178 | — | قيد المراجعة |
| `phase1-backend/tests/market-wheel.integration.mjs` | 597 | — | قيد المراجعة |
| `phase1-backend/tests/marketing-recipient-cap.integration.mjs` | 181 | — | قيد المراجعة |
| `phase1-backend/tests/md1.integration.mjs` | 2091 | — | قيد المراجعة |
| `phase1-backend/tests/md3.integration.mjs` | 461 | — | قيد المراجعة |
| `phase1-backend/tests/md6.integration.mjs` | 408 | — | قيد المراجعة |
| `phase1-backend/tests/merchant-home.integration.mjs` | 290 | — | قيد المراجعة |
| `phase1-backend/tests/merchant-screens.guard.mjs` | 57 | — | قيد المراجعة |
| `phase1-backend/tests/merchant-suspension.integration.mjs` | 512 | — | قيد المراجعة |
| `phase1-backend/tests/messaging-caps.integration.mjs` | 219 | — | قيد المراجعة |
| `phase1-backend/tests/migration-rehearsal.integration.mjs` | 184 | — | قيد المراجعة |
| `phase1-backend/tests/module-registry.unit.mjs` | 108 | — | قيد المراجعة |
| `phase1-backend/tests/oldest-first-list.unit.mjs` | 29 | — | قيد المراجعة |
| `phase1-backend/tests/openapi.guard.mjs` | 337 | — | قيد المراجعة |
| `phase1-backend/tests/order-export.unit.mjs` | 24 | — | قيد المراجعة |
| `phase1-backend/tests/order-money.guard.mjs` | 214 | — | قيد المراجعة |
| `phase1-backend/tests/order-transitions-mirror.guard.mjs` | 105 | — | قيد المراجعة |
| `phase1-backend/tests/outcome-vocabulary.guard.mjs` | 112 | — | قيد المراجعة |
| `phase1-backend/tests/owner-bootstrap.integration.mjs` | 122 | — | قيد المراجعة |
| `phase1-backend/tests/owner-surface.guard.mjs` | 108 | — | قيد المراجعة |
| `phase1-backend/tests/p27-brand.integration.mjs` | 911 | — | قيد المراجعة |
| `phase1-backend/tests/paged-screens.guard.mjs` | 150 | — | قيد المراجعة |
| `phase1-backend/tests/password-hash.unit.mjs` | 166 | — | قيد المراجعة |
| `phase1-backend/tests/password-mirror.guard.mjs` | 220 | — | قيد المراجعة |
| `phase1-backend/tests/password-policy-check.mjs` | 197 | — | قيد المراجعة |
| `phase1-backend/tests/payment-methods.integration.mjs` | 260 | — | قيد المراجعة |
| `phase1-backend/tests/pc1.platform-contact.integration.mjs` | 673 | — | قيد المراجعة |
| `phase1-backend/tests/perf-budget.guard.mjs` | 100 | — | قيد المراجعة |
| `phase1-backend/tests/perf-index-evidence.mjs` | 478 | — | قيد المراجعة |
| `phase1-backend/tests/pg1.integration.mjs` | 393 | — | قيد المراجعة |
| `phase1-backend/tests/pg2.browser-acceptance.mjs` | 624 | — | قيد المراجعة |
| `phase1-backend/tests/pg2.integration.mjs` | 2465 | — | قيد المراجعة |
| `phase1-backend/tests/pg3.integration.mjs` | 709 | — | قيد المراجعة |
| `phase1-backend/tests/pg6.arabic-search.integration.mjs` | 735 | — | قيد المراجعة |
| `phase1-backend/tests/phase10.composite-server.runtime.mjs` | 156 | — | قيد المراجعة |
| `phase1-backend/tests/phase13.browser-flow.mjs` | 131 | — | قيد المراجعة |
| `phase1-backend/tests/phase14.browser-acceptance.mjs` | 327 | — | قيد المراجعة |
| `phase1-backend/tests/phase15.browser-acceptance.mjs` | 231 | — | قيد المراجعة |
| `phase1-backend/tests/phase16.browser-acceptance.mjs` | 186 | — | قيد المراجعة |
| `phase1-backend/tests/phase17.browser-acceptance.mjs` | 283 | — | قيد المراجعة |
| `phase1-backend/tests/phase19a.sessions.integration.mjs` | 355 | — | قيد المراجعة |
| `phase1-backend/tests/phase19b.owner-totp.integration.mjs` | 437 | — | قيد المراجعة |
| `phase1-backend/tests/phase19c.password-change.integration.mjs` | 340 | — | قيد المراجعة |
| `phase1-backend/tests/phase20a.browser-acceptance.mjs` | 429 | — | قيد المراجعة |
| `phase1-backend/tests/phase20a.variants.integration.mjs` | 701 | — | قيد المراجعة |
| `phase1-backend/tests/phase20b.browser-acceptance.mjs` | 515 | — | قيد المراجعة |
| `phase1-backend/tests/phase20b1.integration.mjs` | 1207 | — | قيد المراجعة |
| `phase1-backend/tests/phase20b2.integration.mjs` | 953 | — | قيد المراجعة |
| `phase1-backend/tests/phase20b3.integration.mjs` | 810 | — | قيد المراجعة |
| `phase1-backend/tests/phase6.browser-flow.mjs` | 140 | — | قيد المراجعة |
| `phase1-backend/tests/phase7.browser-flow.mjs` | 184 | — | قيد المراجعة |
| `phase1-backend/tests/phase7.product-management.integration.mjs` | 643 | — | قيد المراجعة |
| `phase1-backend/tests/phase8a.order-lifecycle.integration.mjs` | 355 | — | قيد المراجعة |
| `phase1-backend/tests/phase8b.browser-acceptance.mjs` | 458 | — | قيد المراجعة |
| `phase1-backend/tests/phase9a.storefront.integration.mjs` | 1289 | — | قيد المراجعة |
| `phase1-backend/tests/phase9b.browser-acceptance.mjs` | 562 | — | قيد المراجعة |
| `phase1-backend/tests/phase9b.cookie-session.acceptance.mjs` | 258 | — | قيد المراجعة |
| `phase1-backend/tests/phone-normalisation.unit.mjs` | 127 | — | قيد المراجعة |
| `phase1-backend/tests/plans-management.integration.mjs` | 518 | — | قيد المراجعة |
| `phase1-backend/tests/platform-health.integration.mjs` | 193 | — | قيد المراجعة |
| `phase1-backend/tests/platform-nav.guard.mjs` | 168 | — | قيد المراجعة |
| `phase1-backend/tests/pos-offline.browser-acceptance.mjs` | 581 | — | قيد المراجعة |
| `phase1-backend/tests/pos-race.integration.mjs` | 212 | — | قيد المراجعة |
| `phase1-backend/tests/pos.browser-acceptance.mjs` | 629 | — | قيد المراجعة |
| `phase1-backend/tests/pos.integration.mjs` | 1088 | — | قيد المراجعة |
| `phase1-backend/tests/pr1.browser-acceptance.mjs` | 331 | — | قيد المراجعة |
| `phase1-backend/tests/pr1.password-recovery.integration.mjs` | 1049 | — | قيد المراجعة |
| `phase1-backend/tests/price-label.unit.mjs` | 20 | — | قيد المراجعة |
| `phase1-backend/tests/ps1.browser-acceptance.mjs` | 263 | — | قيد المراجعة |
| `phase1-backend/tests/ps1.platform-staff.integration.mjs` | 1470 | — | قيد المراجعة |
| `phase1-backend/tests/public-bytes-cache.guard.mjs` | 135 | — | قيد المراجعة |
| `phase1-backend/tests/public-rails.integration.mjs` | 288 | — | قيد المراجعة |
| `phase1-backend/tests/rate-limit-key.integration.mjs` | 233 | — | قيد المراجعة |
| `phase1-backend/tests/ready-endpoint.integration.mjs` | 150 | — | قيد المراجعة |
| `phase1-backend/tests/rehearsal.e2e.mjs` | 330 | — | قيد المراجعة |
| `phase1-backend/tests/restore-args.unit.mjs` | 102 | — | قيد المراجعة |
| `phase1-backend/tests/retention.integration.mjs` | 948 | — | قيد المراجعة |
| `phase1-backend/tests/review-fixes.integration.mjs` | 459 | — | قيد المراجعة |
| `phase1-backend/tests/ri1.return-inspection.integration.mjs` | 654 | — | قيد المراجعة |
| `phase1-backend/tests/schema-fields-sent.guard.mjs` | 92 | — | قيد المراجعة |
| `phase1-backend/tests/search-mirror.guard.mjs` | 337 | — | قيد المراجعة |
| `phase1-backend/tests/security-headers.guard.mjs` | 580 | — | قيد المراجعة |
| `phase1-backend/tests/security-pass.acceptance.mjs` | 559 | — | قيد المراجعة |
| `phase1-backend/tests/sentry-scrub.unit.mjs` | 162 | — | قيد المراجعة |
| `phase1-backend/tests/serializable-retry.unit.mjs` | 227 | — | قيد المراجعة |
| `phase1-backend/tests/store-banners.integration.mjs` | 401 | — | قيد المراجعة |
| `phase1-backend/tests/storefront-config.guard.mjs` | 118 | — | قيد المراجعة |
| `phase1-backend/tests/storefront-config.integration.mjs` | 635 | — | قيد المراجعة |
| `phase1-backend/tests/storefront-routes.guard.mjs` | 89 | — | قيد المراجعة |
| `phase1-backend/tests/surface.guard.mjs` | 366 | — | قيد المراجعة |
| `phase1-backend/tests/sw-precache.guard.mjs` | 164 | — | قيد المراجعة |
| `phase1-backend/tests/template-residue.guard.mjs` | 135 | — | قيد المراجعة |
| `phase1-backend/tests/theme-tokens.guard.mjs` | 97 | — | قيد المراجعة |
| `phase1-backend/tests/totp-qr.unit.mjs` | 75 | — | قيد المراجعة |
| `phase1-backend/tests/totp-rfc-check.mjs` | 34 | — | قيد المراجعة |
| `phase1-backend/tests/trial-expiry.integration.mjs` | 327 | — | قيد المراجعة |
| `phase1-backend/tests/ui-conventions.guard.mjs` | 64 | — | قيد المراجعة |
| `phase1-backend/tests/upload-limits.guard.mjs` | 158 | — | قيد المراجعة |
| `phase1-backend/tests/validation-adoption.guard.mjs` | 100 | — | قيد المراجعة |
| `phase1-backend/tests/wa1.whatsapp-manual.integration.mjs` | 497 | — | قيد المراجعة |
| `phase1-backend/tests/worker-scheduling.unit.mjs` | 280 | — | قيد المراجعة |
| `phase1-backend/tests/worker-timers.guard.mjs` | 94 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/child-process.mjs` | 28 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/deleted-leak-guard.ts` | 338 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/fake-notification-provider.ts` | 46 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/login-timing.ts` | 91 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/own-provisioned-password.ts` | 55 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/own-staff-password.ts` | 60 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/plan-terms.ts` | 28 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/register-merchant.ts` | 61 | — | قيد المراجعة |
| `phase1-backend/tests/helpers/test-database-guard.ts` | 39 | — | قيد المراجعة |

## النتائج

### ت-١ — اختبار موجود لا يُشغَّل

`pc1.platform-contact.integration.mjs` له سكربت بلا خطوة CI: الدليل الوحيد على أنّ مشرفاً يملك صلاحيات المنصّة التسع لا يغيّر رقم الدعم المنشور، وأنّ كلمة سرّ المالك تبقى حين يغيّر بريده — لا يُشغَّل على أيّ دفع. سمّته مراجعة سابقة ولم يمنع شيءٌ التكرار.

- الإصلاح: خطوة CI، وحارس `ci-wiring` (`pnpm ci:wiring`) يتتبّع خطوات CI والسكربتات واستيراد الاختبارات؛ فشل يسمّي `pc1` قبل الخطوة ونجح بعدها.

### ت-٢ — كسرٌ متعمَّد لأسطر حرجة: ٨ من ١١ لم يلحظها أيّ اختبار

كُسر كلّ سطر وحده، وشُغّلت الاختبارات التي تذكره (ثمّ مجموعة أوسع للناجين)، وأُعيد السطر:

| الكسر | النتيجة أوّلاً |
|---|---|
| العمولة تُقرَّب للأسفل بدل الأقرب | نجا (cd3، review-fixes، ps1، cd5، market-rewards) |
| نافذة عكس الإرجاع ضعفان | نجا (cd3 — الإرجاع يفحص النافذة قبل الدفتر) |
| عكس آليّ ثانٍ للطلب نفسه | نجا |
| عكس يدويّ ثانٍ (`ALREADY_REVERSED`) | نجا |
| قفل الطلب في العكس اليدويّ (إصلاح الدفعة ٢، م-١٠) | نجا |
| رفض الكتابة من موقع شقيق (CSRF `same-site`) | أُمسك (ri1) |
| المبلغ المحصَّل عند التسليم لطلب مُعاد مبلغه | نجا (delivery، md1) |
| شرط المخزون عند إتمام طلب انقضى حجزه | نجا (inventory-cas، guest-checkout، market-cart، md1، retention، phase9a، phase20a) |
| شرط المخزون في POS مع المحجوز | أُمسك (pos) |
| شرط المخزون عند شطب مرتجع | نجا (ri1، inventory-movements) |
| إلغاء الزبون يُحسب على المتجر | أُمسك (market-stores) |

نمطان: اختبارات تحسب المتوقَّع بالصيغة نفسها التي تفحصها (`Math.round(...)` في الاختبار)، فلا تختلف عن الكود أبداً؛ وحالات حدّ لا يسأل عنها أحد (المرّة الثانية، اليوم السادس عشر، الطلب المُعاد مبلغه).

**الإصلاح ١ — قواعد الدفتر الثلاث:** `ledger-rules.unit.mjs` (`pnpm ledger:rules`) بقيم مكتوبة باليد (١٢٣٥٠ × ٥٪ = ٦١٨ لا ٦١٧)، وحدود النافذة (١٥ يوماً تُعكس، ١٥٫١ لا)، ومرّة واحدة — بمعاملة بديلة، فالقاعدة قاعدة الدالّة لا قاعدة البيانات. الكسور الأربعة (مع التقريب للأعلى) أُمسكت.

**الإصلاح ٢ — العكس اليدويّ مرّة واحدة:** `ps1` يطلب العكس ثانيةً (٤٠٩ `ALREADY_REVERSED`)، ثمّ نقرتين معاً على خمسة طلبات مرتجعة (عكسٌ واحد ورفضٌ واحد في كلّ مرّة). أُمسك الكسران (حذف الرفض، وحذف القفل). وحين حُذف القفل كتب السباق فعلاً عكسَين للطلب نفسه في قاعدة الاختبار — المال يُطرح مرّتين — ولم ترفض القاعدة الثاني. فأُضيفت الهجرة `20261129100000_one_reversal_per_order`: فهرس فريد جزئيّ، عكسٌ واحد لكلّ طلب (`returned` حالة نهائيّة، فلا عكس ثانٍ مشروع). `db-checks` يكتب عكساً ثانياً: قُبل قبل الهجرة ورُفض بعدها.

**الإصلاح ٣ — طلب مُعاد مبلغه لا يُحصَّل عند الباب:** `delivery-cod` أضاف طلباً `refunded` إلى جدول الدفع المسبق: صفر في كشف المندوب وفي التسوية. أُمسك الكسر.

**الإصلاح ٤ — المخزون لا يكفي، فيُقال للتاجر بكلماته:** `ri1` أضاف حالتين: شطب مرتجع أكبر من المخزون المتبقّي، وإتمام طلب لم يعد المخزون يغطّي حجزه. كلاهما ٤٢٢ `INSUFFICIENT_AVAILABLE_STOCK` ولا يتحرّك شيء، ثمّ يُسوّى الطلب حين يعود المخزون. قبلها كان حذف شرط المخزون لا يلحظه أحد — قيد القاعدة `stock_quantity >= 0` يمنع السالب، لكن كخطأ ٥٠٠ بلا رسالة. الكسران أُمسكا.

**الحصيلة:** الكسور الثمانية الناجية كلّها صارت تُسقط اختباراً.
