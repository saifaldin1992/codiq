# `market-account`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — حساب المتسوّق وعناوينه ودخوله.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (15)

- `POST /market/auth/code`
- `POST /market/auth/logout`
- `POST /market/auth/verify`
- `GET /market/me`
- `PUT /market/me`
- `GET /market/me/addresses`
- `POST /market/me/addresses`
- `PUT /market/me/addresses/:addressId`
- `DELETE /market/me/addresses/:addressId`
- `POST /market/me/addresses/:addressId/default`
- `GET /market/me/addresses/:addressId/delivery`
- `POST /market/me/addresses/phone-code`
- `POST /market/me/avatar`
- `DELETE /market/me/avatar`
- `GET /market/me/avatar`

## الجداول (5)

`delivery_rates`، `districts`، `shopper_addresses`، `shopper_otp_challenges`، `shoppers`

## الاختبارات

`pnpm market:account`، `pnpm market:account:browser`، `pnpm market:campaigns`، `pnpm market:cart`، `pnpm market:help`، `pnpm market:orders`، `pnpm market:partner`، `pnpm market:payments`، `pnpm market:reels`، `pnpm market:rewards`، `pnpm market:support`، `pnpm market:wheel`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `account.service.ts`، `otp.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
