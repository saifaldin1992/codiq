# `messaging`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

الرسائل — المتجر وزبونه والمساعد، ولكلّ متجر رسائله.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (33)

- `GET /market/messages`
- `POST /market/messages`
- `GET /market/messages/:conversationId`
- `POST /market/messages/:conversationId`
- `POST /market/messages/:conversationId/block`
- `DELETE /market/messages/:conversationId/block`
- `POST /market/messages/:conversationId/close`
- `DELETE /market/messages/:conversationId/messages/:messageId`
- `PUT /market/messages/:conversationId/mute`
- `POST /market/messages/:conversationId/rating`
- `GET /merchant/stores/:storeSlug/messages`
- `POST /merchant/stores/:storeSlug/messages`
- `GET /merchant/stores/:storeSlug/messages/:conversationId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/block`
- `DELETE /merchant/stores/:storeSlug/messages/:conversationId/block`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/close`
- `DELETE /merchant/stores/:storeSlug/messages/:conversationId/messages/:messageId`
- `PUT /merchant/stores/:storeSlug/messages/:conversationId/mute`
- `GET /merchant/stores/:storeSlug/saved-replies`
- `POST /merchant/stores/:storeSlug/saved-replies`
- `PATCH /merchant/stores/:storeSlug/saved-replies/:replyId`
- `DELETE /merchant/stores/:storeSlug/saved-replies/:replyId`
- `GET /store/:storeSlug/account/messages`
- `POST /store/:storeSlug/account/messages`
- `GET /store/:storeSlug/account/messages/:conversationId`
- `POST /store/:storeSlug/account/messages/:conversationId`
- `POST /store/:storeSlug/account/messages/:conversationId/block`
- `DELETE /store/:storeSlug/account/messages/:conversationId/block`
- `POST /store/:storeSlug/account/messages/:conversationId/close`
- `DELETE /store/:storeSlug/account/messages/:conversationId/messages/:messageId`
- `PUT /store/:storeSlug/account/messages/:conversationId/mute`
- `POST /store/:storeSlug/account/messages/:conversationId/rating`

## الجداول (14)

`conversation_messages`، `conversation_participants`، `conversation_ratings`، `conversations`، `customer_addresses`، `customers`، `delivery_rates`، `merchants`، `notification_outbox`، `shopper_addresses`، `shoppers`، `store_orders`، `store_saved_replies`، `stores`

## الاختبارات

`pnpm messaging:desk`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
