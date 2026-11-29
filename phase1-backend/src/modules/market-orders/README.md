# `market-orders`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — ما بعد البيع: المراحل والإلغاء والإرجاع والتقييم.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (10)

- `GET /market/after-sales/options`
- `POST /market/orders/:orderId/cancel`
- `PUT /market/orders/:orderId/rating`
- `POST /market/orders/:orderId/return`
- `DELETE /market/orders/:orderId/return`
- `GET /market/ratings`
- `GET /market/ratings/pending`
- `PUT /merchant/stores/:storeSlug/orders/:orderId/delivery-stage`
- `POST /merchant/stores/:storeSlug/orders/:orderId/handover`
- `GET /merchant/stores/:storeSlug/orders/:orderId/market`

## الجداول (6)

`ledger_entries`، `order_handover_codes`، `order_items`، `order_ratings`، `return_requests`، `store_orders`

## الاختبارات

`pnpm market:orders`، `pnpm market:orders:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `after-sales.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
