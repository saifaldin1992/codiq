# `market-cart`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — السلّة الموحّدة والدفع لكلّ متجر.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (11)

- `GET /market/cart`
- `DELETE /market/cart`
- `POST /market/cart/accept-prices`
- `POST /market/cart/items`
- `PATCH /market/cart/items/:lineId`
- `DELETE /market/cart/items/:lineId`
- `GET /market/checkout/:storeSlug`
- `POST /market/checkout/:storeSlug`
- `POST /market/checkout/:storeSlug/instalments`
- `GET /market/orders`
- `GET /market/orders/:orderId`

## الجداول (13)

`cart_items`، `customers`، `delivery_rates`، `inventory_reservations`، `market_cart_items`، `market_carts`، `market_payments`، `product_addons`، `product_variants`، `shopper_addresses`، `shopping_carts`، `store_orders`، `stores`

## الاختبارات

`pnpm market:cart`، `pnpm market:cart:browser`، `pnpm market:choices`، `pnpm market:partner`، `pnpm market:password`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `cart.service.ts`، `checkout.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
