# `till`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

شاشة الكاشير بجانب البيع نفسه: الرمز الممسوح، والوصل، والإرجاع، وإغلاق اليوم (ق-520).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (10)

- `GET /merchant/stores/:storeSlug/orders/:orderId/till-returns`
- `GET /merchant/stores/:storeSlug/pos/day`
- `GET /merchant/stores/:storeSlug/pos/day-closes`
- `POST /merchant/stores/:storeSlug/pos/day/close`
- `PUT /merchant/stores/:storeSlug/pos/receipt`
- `POST /merchant/stores/:storeSlug/pos/returns`
- `GET /merchant/stores/:storeSlug/pos/returns/recent`
- `GET /merchant/stores/:storeSlug/pos/returns/sale`
- `GET /merchant/stores/:storeSlug/pos/scan`
- `GET /merchant/stores/:storeSlug/pos/setup`

## الجداول (12)

`merchants`، `order_items`، `pos_day_closes`، `pos_devices`، `pos_returns`، `pos_ticket_shortfalls`، `pos_tickets`، `product_variants`، `products`، `staff`، `store_orders`، `stores`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
