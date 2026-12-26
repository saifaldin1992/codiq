# `customer-sign-in`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

دخول الزبون في متجر التاجر برمز على رقمه أو بريده (ق-519).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (7)

- `POST /store/:storeSlug/account/code`
- `GET /store/:storeSlug/account/email`
- `POST /store/:storeSlug/account/email/code`
- `POST /store/:storeSlug/account/email/confirm`
- `POST /store/:storeSlug/account/enter`
- `POST /store/:storeSlug/account/login/email`
- `GET /store/:storeSlug/account/ways`

## الجداول (2)

`customers`، `stores`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
