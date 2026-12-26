# `delivery-rates`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

سعر توصيل واحد لكلّ المحافظات بخطوة واحدة.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (8)

- `PUT /merchant/stores/:storeSlug/delivery-rates`
- `POST /merchant/stores/:storeSlug/delivery-rates/accept`
- `GET /merchant/stores/:storeSlug/free-delivery`
- `PUT /merchant/stores/:storeSlug/free-delivery`
- `GET /merchant/stores/:storeSlug/order-terms`
- `PUT /merchant/stores/:storeSlug/order-terms`
- `GET /merchant/stores/:storeSlug/pickup`
- `PUT /merchant/stores/:storeSlug/pickup`

## الجداول (0)

—

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
