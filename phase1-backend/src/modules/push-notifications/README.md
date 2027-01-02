# `push-notifications`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

إشعارات الهاتف للمتسوّق والتاجر (ق-322، ق-566).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (12)

- `GET /market/push/subscription`
- `PUT /market/push/subscription`
- `DELETE /market/push/subscription`
- `GET /merchant/push/subscription`
- `PUT /merchant/push/subscription`
- `DELETE /merchant/push/subscription`
- `GET /merchant/stores/:storeSlug/push/broadcasts`
- `POST /merchant/stores/:storeSlug/push/broadcasts`
- `GET /public/push/key`
- `GET /store/:storeSlug/push/subscription`
- `PUT /store/:storeSlug/push/subscription`
- `DELETE /store/:storeSlug/push/subscription`

## الجداول (9)

`market_deal_slots`، `market_deals`، `push_subscriptions`، `shopper_followed_stores`، `shopper_marketing_pushes`، `shoppers`، `store_orders`، `store_push_broadcasts`، `stores`

## الاختبارات

`pnpm push:broadcast:test`، `pnpm push:deals:test`، `pnpm push:many:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
