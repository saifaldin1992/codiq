# `stock-count`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

جرد المخزون: العدّ، والفرق، وتصحيحه بموافقة التاجر (ق-534).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (9)

- `GET /merchant/stores/:storeSlug/inventory/count`
- `POST /merchant/stores/:storeSlug/inventory/counts`
- `DELETE /merchant/stores/:storeSlug/inventory/counts/:countId`
- `GET /merchant/stores/:storeSlug/inventory/counts/:countId/differences`
- `POST /merchant/stores/:storeSlug/inventory/counts/:countId/finish`
- `GET /merchant/stores/:storeSlug/inventory/counts/:countId/lines`
- `PUT /merchant/stores/:storeSlug/inventory/counts/:countId/lines/:variantId`
- `PUT /merchant/stores/:storeSlug/inventory/counts/:countId/lines/:variantId/reason`
- `GET /merchant/stores/:storeSlug/inventory/counts/:countId/report.xlsx`

## الجداول (8)

`inventory_movements`، `inventory_reservations`، `product_categories`، `product_variants`، `products`، `stock_count_lines`، `stock_counts`، `store_orders`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts` (لا ملفّ له بعد).
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
