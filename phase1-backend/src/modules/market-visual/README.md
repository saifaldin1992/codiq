# `market-visual`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — البحث بالصورة.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (4)

- `GET /market/products/:productId/look-alike`
- `POST /market/search/image`
- `GET /platform/market/image-index`
- `POST /platform/market/image-index/run`

## الجداول (5)

`merchants`، `product_image_embeddings`، `product_images`، `products`، `stores`

## الاختبارات

`pnpm market:visual`، `pnpm market:visual:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `visual.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
