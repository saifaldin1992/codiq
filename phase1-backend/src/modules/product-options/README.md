# `product-options`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

القياسات والألوان: كلّ التركيبات برموزها في ضغطة واحدة (ق-530)، والقوائم المحفوظة (ق-531).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (4)

- `GET /merchant/stores/:storeSlug/catalog/option-lists`
- `PUT /merchant/stores/:storeSlug/catalog/option-lists`
- `DELETE /merchant/stores/:storeSlug/catalog/option-lists/:listId`
- `PUT /merchant/stores/:storeSlug/catalog/products/:productId/options`

## الجداول (4)

`inventory_movements`، `product_variants`، `products`، `store_option_lists`

## الاختبارات

`pnpm product-options:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts` (لا ملفّ له بعد).
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
