# `messaging`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

الرسائل — المتجر وزبونه والمساعد، ولكلّ متجر رسائله.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (65)

- `GET /market/messages`
- `POST /market/messages`
- `GET /market/messages/:conversationId`
- `POST /market/messages/:conversationId`
- `POST /market/messages/:conversationId/block`
- `DELETE /market/messages/:conversationId/block`
- `POST /market/messages/:conversationId/close`
- `POST /market/messages/:conversationId/escalate`
- `DELETE /market/messages/:conversationId/messages/:messageId`
- `POST /market/messages/:conversationId/messages/:messageId/report`
- `PUT /market/messages/:conversationId/mute`
- `POST /market/messages/:conversationId/rating`
- `GET /merchant/broadcasts`
- `POST /merchant/broadcasts/:broadcastId/read`
- `GET /merchant/stores/:storeSlug/messages`
- `POST /merchant/stores/:storeSlug/messages`
- `GET /merchant/stores/:storeSlug/messages/:conversationId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/block`
- `DELETE /merchant/stores/:storeSlug/messages/:conversationId/block`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/close`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/escalate`
- `DELETE /merchant/stores/:storeSlug/messages/:conversationId/messages/:messageId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/messages/:messageId/report`
- `PUT /merchant/stores/:storeSlug/messages/:conversationId/mute`
- `GET /merchant/stores/:storeSlug/platform-thread`
- `POST /merchant/stores/:storeSlug/platform-thread`
- `GET /merchant/stores/:storeSlug/saved-replies`
- `POST /merchant/stores/:storeSlug/saved-replies`
- `PATCH /merchant/stores/:storeSlug/saved-replies/:replyId`
- `DELETE /merchant/stores/:storeSlug/saved-replies/:replyId`
- `GET /merchant/stores/:storeSlug/team-messages`
- `GET /merchant/stores/:storeSlug/team-messages/:threadId`
- `POST /merchant/stores/:storeSlug/team-messages/:threadId`
- `POST /merchant/stores/:storeSlug/team-messages/direct`
- `GET /platform/messages/assistant-usage`
- `GET /platform/messages/broadcasts`
- `POST /platform/messages/broadcasts`
- `GET /platform/messages/escalations`
- `GET /platform/messages/escalations/:conversationId`
- `POST /platform/messages/escalations/:conversationId`
- `POST /platform/messages/escalations/:conversationId/resolve`
- `GET /platform/messages/reports`
- `POST /platform/messages/reports/:reportId/decision`
- `GET /platform/messages/threads`
- `POST /platform/messages/threads`
- `GET /platform/messages/threads/:threadId`
- `POST /platform/messages/threads/:threadId`
- `POST /platform/messages/threads/:threadId/close`
- `GET /platform/team-messages`
- `GET /platform/team-messages/:threadId`
- `POST /platform/team-messages/:threadId`
- `POST /platform/team-messages/direct`
- `GET /store/:storeSlug/account/messages`
- `POST /store/:storeSlug/account/messages`
- `GET /store/:storeSlug/account/messages/:conversationId`
- `POST /store/:storeSlug/account/messages/:conversationId`
- `POST /store/:storeSlug/account/messages/:conversationId/block`
- `DELETE /store/:storeSlug/account/messages/:conversationId/block`
- `POST /store/:storeSlug/account/messages/:conversationId/close`
- `POST /store/:storeSlug/account/messages/:conversationId/escalate`
- `DELETE /store/:storeSlug/account/messages/:conversationId/messages/:messageId`
- `POST /store/:storeSlug/account/messages/:conversationId/messages/:messageId/report`
- `PUT /store/:storeSlug/account/messages/:conversationId/mute`
- `POST /store/:storeSlug/account/messages/:conversationId/rating`

## الجداول (29)

`assistant_model_calls`، `conversation_messages`، `conversation_participants`، `conversation_ratings`، `conversation_reports`، `conversations`، `customer_addresses`، `customers`، `delivery_rates`، `merchant_subscriptions`، `merchants`، `notification_outbox`، `plans`، `platform_broadcast_recipients`، `platform_broadcasts`، `platform_owners`، `platform_staff`، `platform_thread_messages`، `platform_threads`، `shopper_addresses`، `shoppers`، `staff`، `store_orders`، `store_saved_replies`، `store_staff_memberships`، `stores`، `team_messages`، `team_reads`، `team_threads`

## الاختبارات

`pnpm messaging:desk`، `pnpm messaging:platform`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
