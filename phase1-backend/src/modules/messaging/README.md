# `messaging`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

الرسائل — المتجر وزبونه والمساعد، ولكلّ متجر رسائله.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (14)

- `GET /market/messages`
- `POST /market/messages`
- `GET /market/messages/:conversationId`
- `POST /market/messages/:conversationId`
- `POST /market/messages/:conversationId/block`
- `DELETE /market/messages/:conversationId/block`
- `DELETE /market/messages/:conversationId/messages/:messageId`
- `GET /merchant/stores/:storeSlug/messages`
- `POST /merchant/stores/:storeSlug/messages`
- `GET /merchant/stores/:storeSlug/messages/:conversationId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId`
- `POST /merchant/stores/:storeSlug/messages/:conversationId/block`
- `DELETE /merchant/stores/:storeSlug/messages/:conversationId/block`
- `DELETE /merchant/stores/:storeSlug/messages/:conversationId/messages/:messageId`

## الجداول (8)

`conversation_messages`، `conversation_participants`، `conversations`، `delivery_rates`، `order_handover_codes`، `shopper_addresses`، `store_orders`، `stores`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
