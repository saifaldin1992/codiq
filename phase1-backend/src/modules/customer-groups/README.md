# `customer-groups`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

مجموعات العملاء اليدويّة (VIP، جملة…) وأعضاؤها.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (5)

- `GET /merchant/stores/:storeSlug/customer-groups`
- `POST /merchant/stores/:storeSlug/customer-groups`
- `PATCH /merchant/stores/:storeSlug/customer-groups/:groupId`
- `DELETE /merchant/stores/:storeSlug/customer-groups/:groupId`
- `PUT /merchant/stores/:storeSlug/customer-groups/:groupId/members`

## الجداول (4)

`coupons`، `customer_group_members`، `customer_groups`، `customers`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts` (لا ملفّ له بعد).
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
