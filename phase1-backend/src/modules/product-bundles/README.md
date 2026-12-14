# `product-bundles`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

الحزم: عدّة منتجات بسعر واحد خلف رابط.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (6)

- `GET /merchant/stores/:storeSlug/bundles`
- `POST /merchant/stores/:storeSlug/bundles`
- `PUT /merchant/stores/:storeSlug/bundles/:bundleId`
- `DELETE /merchant/stores/:storeSlug/bundles/:bundleId`
- `GET /store/:storeSlug/bundles/:bundleId`
- `GET /store/:storeSlug/cart/bundles`

## الجداول (4)

`inventory_reservations`، `product_bundle_items`، `product_bundles`، `product_variants`

## الاختبارات

`pnpm bundles:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
