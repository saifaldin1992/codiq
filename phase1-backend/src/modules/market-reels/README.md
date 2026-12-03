# `market-reels`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — المقاطع القصيرة.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (13)

- `GET /market/reels`
- `GET /market/reels/:reelId`
- `PUT /market/reels/:reelId/like`
- `GET /market/reels/:reelId/poster`
- `GET /market/reels/:reelId/video`
- `POST /market/reels/:reelId/view`
- `POST /merchant/stores/:storeSlug/market-reels`
- `GET /merchant/stores/:storeSlug/market-reels`
- `DELETE /merchant/stores/:storeSlug/market-reels/:reelId`
- `GET /merchant/stores/:storeSlug/market-reels/:reelId/video`
- `GET /platform/market/reels`
- `POST /platform/market/reels/:reelId/decision`
- `GET /platform/market/reels/:reelId/video`

## الجداول (5)

`market_reel_likes`، `market_reel_views`، `market_reels`، `products`، `stores`

## الاختبارات

`pnpm market:reels`، `pnpm market:reels:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `reels.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
