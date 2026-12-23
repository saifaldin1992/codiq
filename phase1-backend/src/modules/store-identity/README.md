# `store-identity`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

توثيق هويّة المتجر: شرط البقاء في السوق (ل-6).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (6)

- `GET /merchant/stores/:storeSlug/identity`
- `POST /merchant/stores/:storeSlug/identity`
- `GET /platform/identity`
- `POST /platform/identity/requests/:requestId/decision`
- `GET /platform/identity/requests/:requestId/document`
- `POST /platform/identity/stores/:storeId/verify`

## الجداول (4)

`notification_outbox`، `platform_owners`، `store_identity_requests`، `stores`

## الاختبارات

`pnpm identity:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
