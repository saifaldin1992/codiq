# `store-roles`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

أدوار الفريق التي يسمّيها المتجر وتسليمها للموظّفين.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (5)

- `GET /merchant/stores/:storeSlug/staff-roles`
- `POST /merchant/stores/:storeSlug/staff-roles`
- `PATCH /merchant/stores/:storeSlug/staff-roles/:roleId`
- `DELETE /merchant/stores/:storeSlug/staff-roles/:roleId`
- `PUT /merchant/stores/:storeSlug/team/:membershipId/custom-role`

## الجداول (3)

`staff_sessions`، `store_roles`، `store_staff_memberships`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts` (لا ملفّ له بعد).
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
