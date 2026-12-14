# `merchant-indicators`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

مؤشّرات الرئيسيّة مقارنةً بالفترة السابقة.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (3)

- `GET /merchant/stores/:storeSlug/dashboard/indicators`
- `GET /merchant/stores/:storeSlug/settings/late-orders`
- `PUT /merchant/stores/:storeSlug/settings/late-orders`

## الجداول (4)

`order_status_events`، `shoppers`، `store_orders`، `stores`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
