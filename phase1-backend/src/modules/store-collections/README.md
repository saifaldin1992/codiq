# `store-collections`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

مجموعات المتجر اليدويّة على واجهته.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (8)

- `GET /merchant/stores/:storeSlug/collections`
- `POST /merchant/stores/:storeSlug/collections`
- `PATCH /merchant/stores/:storeSlug/collections/:collectionId`
- `DELETE /merchant/stores/:storeSlug/collections/:collectionId`
- `PUT /merchant/stores/:storeSlug/collections/:collectionId/products`
- `GET /merchant/stores/:storeSlug/pinned-products`
- `PUT /merchant/stores/:storeSlug/pinned-products`
- `GET /store/:storeSlug/collections`

## الجداول (0)

—

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts` (لا ملفّ له بعد).
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
