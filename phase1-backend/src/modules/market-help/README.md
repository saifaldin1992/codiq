# `market-help`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — المساعدة والتواصل والملاحظات.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (27)

- `POST /market/contact`
- `GET /market/favourites/flags`
- `GET /market/favourites/products`
- `PUT /market/favourites/products/:productId`
- `DELETE /market/favourites/products/:productId`
- `GET /market/favourites/stores`
- `POST /market/feedback`
- `GET /market/feedback/options`
- `GET /market/help`
- `GET /market/inbox`
- `POST /market/inbox/read`
- `POST /market/inbox/read-all`
- `GET /market/inbox/unread`
- `GET /market/me/purchased-from`
- `PUT /market/stores/:storeSlug/follow`
- `DELETE /market/stores/:storeSlug/follow`
- `GET /platform/market/contact-messages`
- `POST /platform/market/contact-messages/:messageId/handled`
- `GET /platform/market/feedback`
- `GET /platform/market/help`
- `POST /platform/market/help/articles`
- `PUT /platform/market/help/articles/:articleId`
- `DELETE /platform/market/help/articles/:articleId`
- `PUT /platform/market/help/contacts`
- `POST /platform/market/help/sections`
- `PUT /platform/market/help/sections/:sectionId`
- `DELETE /platform/market/help/sections/:sectionId`

## الجداول (18)

`customers`، `help_articles`، `help_sections`، `market_app_feedback`، `market_contact_messages`، `market_settings`، `order_status_events`، `products`، `return_requests`، `shopper_favourite_products`، `shopper_followed_stores`، `shopper_inbox_reads`، `shopper_inbox_state`، `shoppers`، `store_orders`، `stores`، `support_ticket_comments`، `support_tickets`

## الاختبارات

`pnpm market:help`، `pnpm market:help:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `favourites.service.ts`، `help.service.ts`، `inbox.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
