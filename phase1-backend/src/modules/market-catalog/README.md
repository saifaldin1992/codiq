# `market-catalog`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — المنتجات والأصناف والبحث.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (11)

- `GET /market/categories`
- `GET /market/categories/:slug`
- `GET /market/products`
- `GET /market/products/:productId`
- `GET /market/search/popular`
- `GET /market/search/suggest`
- `GET /merchant/stores/:storeSlug/market-catalog/categories`
- `PUT /merchant/stores/:storeSlug/market-catalog/categories/:categoryId`
- `GET /merchant/stores/:storeSlug/market-catalog/products`
- `PUT /merchant/stores/:storeSlug/market-catalog/products/:productId`
- `PUT /merchant/stores/:storeSlug/market-catalog/products/:productId/addons`

## الجداول (25)

`delivery_rates`، `market_campaigns`، `market_categories`، `market_collection_items`، `market_collections`، `market_deal_slots`، `market_deals`، `market_mall_stores`، `market_malls`، `market_search_terms`، `merchants`، `order_items`، `platform_brands`، `product_addons`، `product_categories`، `product_images`، `product_market_stats`، `product_reviews`، `product_variants`، `product_views_daily`، `products`، `store_brands`، `store_market_metrics`، `store_orders`، `stores`

## الاختبارات

`pnpm baghdad-windows:test`، `pnpm market:catalog`، `pnpm market:catalog:browser`، `pnpm market:home`، `pnpm market:price`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `categories.service.ts`، `merchant.service.ts`، `products.service.ts`، `search.service.ts`، `stats.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
