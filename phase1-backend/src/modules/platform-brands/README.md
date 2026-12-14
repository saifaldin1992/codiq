# `platform-brands`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

علامات المنصّة وصفحة العلامة في السوق (ك-3).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (9)

- `GET /market/brands/:slug`
- `GET /market/brands/:slug/logo`
- `PUT /merchant/stores/:storeSlug/brands/:brandId/platform-brand`
- `GET /merchant/stores/:storeSlug/platform-brands`
- `GET /platform/brands`
- `POST /platform/brands`
- `PUT /platform/brands/:brandId`
- `DELETE /platform/brands/:brandId`
- `POST /platform/brands/:brandId/logo`

## الجداول (3)

`platform_brands`، `store_brands`، `stores`

## الاختبارات

`pnpm platform-brands:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
