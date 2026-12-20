# `market-stores`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — دليل المتاجر وصفحة المتجر وترتيبه.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (22)

- `GET /market/map/config`
- `GET /market/map/tiles/:z/:x/:y`
- `GET /market/ranking`
- `GET /market/stores`
- `GET /market/stores/:storeSlug`
- `GET /market/stores/:storeSlug/cover`
- `GET /market/stores/:storeSlug/rating-summary`
- `GET /market/stores/:storeSlug/reviews`
- `GET /market/stores/map`
- `GET /market/stores/on-route`
- `GET /merchant/stores/:storeSlug/market-profile`
- `PUT /merchant/stores/:storeSlug/market-profile`
- `POST /merchant/stores/:storeSlug/market-profile/cover`
- `DELETE /merchant/stores/:storeSlug/market-profile/cover`
- `POST /merchant/stores/:storeSlug/market-profile/listing`
- `DELETE /merchant/stores/:storeSlug/market-profile/listing`
- `GET /platform/market/commission`
- `PUT /platform/market/commission`
- `POST /platform/market/metrics/recompute`
- `GET /platform/market/stores`
- `PUT /platform/market/stores/:storeId/decision`
- `PUT /platform/market/stores/:storeId/flags`

## الجداول (13)

`districts`، `merchants`، `order_ratings`، `order_status_events`، `payment_methods`، `product_reviews`، `product_variants`، `products`، `store_market_metrics`، `store_opening_hours`، `store_orders`، `store_visits_daily`، `stores`

## الاختبارات

`pnpm backend:review`، `pnpm baghdad-windows:test`، `pnpm market:map`، `pnpm market:orders`، `pnpm market:score`، `pnpm market:stores`، `pnpm market:stores:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `directory.service.ts`، `map-tiles.service.ts`، `metrics.service.ts`، `moderation.service.ts`، `profile.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
