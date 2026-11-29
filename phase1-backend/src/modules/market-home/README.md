# `market-home`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — الصفحة الرئيسة: البانرات والمجموعات والأقسام.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (25)

- `POST /market/banners/:bannerId/events`
- `GET /market/banners/:bannerId/image`
- `GET /market/collections/:slug`
- `GET /market/home`
- `GET /market/malls/:slug`
- `GET /platform/market/banners`
- `POST /platform/market/banners`
- `PUT /platform/market/banners/:bannerId`
- `DELETE /platform/market/banners/:bannerId`
- `POST /platform/market/banners/:bannerId/image`
- `GET /platform/market/categories`
- `POST /platform/market/categories`
- `PUT /platform/market/categories/:categoryId`
- `GET /platform/market/collections`
- `POST /platform/market/collections`
- `PUT /platform/market/collections/:collectionId`
- `DELETE /platform/market/collections/:collectionId`
- `PUT /platform/market/collections/:collectionId/items`
- `GET /platform/market/home-sections`
- `PUT /platform/market/home-sections`
- `GET /platform/market/malls`
- `POST /platform/market/malls`
- `PUT /platform/market/malls/:mallId`
- `DELETE /platform/market/malls/:mallId`
- `PUT /platform/market/malls/:mallId/stores`

## الجداول (10)

`market_banners`، `market_categories`، `market_collection_items`، `market_collections`، `market_home_sections`، `market_mall_stores`، `market_malls`، `merchants`، `products`، `stores`

## الاختبارات

`pnpm market:home`، `pnpm market:home:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `content.service.ts`، `home.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
