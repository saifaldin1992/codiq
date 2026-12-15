# `digital-products`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

رموز ومحتوى يُسلَّمان بعد الدفع.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (8)

- `GET /market/orders/:orderId/digital`
- `GET /merchant/stores/:storeSlug/catalog/products/:productId/digital`
- `PUT /merchant/stores/:storeSlug/catalog/products/:productId/digital`
- `POST /merchant/stores/:storeSlug/catalog/products/:productId/digital/codes`
- `DELETE /merchant/stores/:storeSlug/catalog/products/:productId/digital/codes/:codeId`
- `GET /merchant/stores/:storeSlug/orders/:orderId/digital`
- `POST /merchant/stores/:storeSlug/orders/:orderId/digital/deliver`
- `GET /store/:storeSlug/account/orders/:orderId/digital`

## الجداول (3)

`digital_codes`، `products`، `store_orders`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
