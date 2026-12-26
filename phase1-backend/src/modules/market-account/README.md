# `market-account`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — حساب المتسوّق وعناوينه ودخوله.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (20)

- `POST /market/auth/confirm-email`
- `POST /market/auth/login`
- `POST /market/auth/logout`
- `POST /market/auth/recovery`
- `POST /market/auth/recovery/code`
- `POST /market/auth/register`
- `GET /market/me`
- `PUT /market/me`
- `GET /market/me/addresses`
- `POST /market/me/addresses`
- `PUT /market/me/addresses/:addressId`
- `DELETE /market/me/addresses/:addressId`
- `POST /market/me/addresses/:addressId/default`
- `GET /market/me/addresses/:addressId/delivery`
- `POST /market/me/avatar`
- `DELETE /market/me/avatar`
- `GET /market/me/avatar`
- `POST /market/me/confirm-email/resend`
- `POST /market/me/phone-code`
- `POST /market/me/phone-code/verify`

## الجداول (7)

`delivery_rates`، `districts`، `notification_outbox`، `push_subscriptions`، `shopper_addresses`، `shopper_email_confirmations`، `shoppers`

## الاختبارات

`pnpm market:account`، `pnpm market:account:browser`، `pnpm phone-codes:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `account.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
