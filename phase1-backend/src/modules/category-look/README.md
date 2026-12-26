# `category-look`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

أقسام المتجر: صورتها وترتيبها وإخفاؤها.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (5)

- `PUT /merchant/stores/:storeSlug/catalog/categories/:categoryId/hidden`
- `POST /merchant/stores/:storeSlug/catalog/categories/:categoryId/picture`
- `DELETE /merchant/stores/:storeSlug/catalog/categories/:categoryId/picture`
- `PUT /merchant/stores/:storeSlug/catalog/categories/order`
- `GET /store/:storeSlug/categories/:categoryId/picture`

## الجداول (1)

`product_categories`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts` (لا ملفّ له بعد).
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
