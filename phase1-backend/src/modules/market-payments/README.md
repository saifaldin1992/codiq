# `market-payments`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — الدفع بالبطاقة والتقسيط.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (4)

- `GET /market/payments/:paymentId`
- `POST /market/payments/:paymentId/test-provider`
- `POST /payments/webhooks/card`
- `GET /platform/market/payments`

## الجداول (7)

`checkout_requests`، `market_cart_items`، `market_payment_events`، `market_payments`، `products`، `shopping_carts`، `store_orders`

## الاختبارات

`pnpm market:payments`، `pnpm market:payments:browser`، `pnpm store:card:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `payments.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
