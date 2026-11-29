# `market-support`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — تذاكر الدعم ومرفقاتها.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (21)

- `GET /market/orders/:orderId/ticket-eligibility`
- `POST /market/tickets`
- `GET /market/tickets`
- `GET /market/tickets/:ticketId`
- `POST /market/tickets/:ticketId/attachments`
- `GET /market/tickets/:ticketId/attachments/:attachmentId`
- `POST /market/tickets/:ticketId/confirm`
- `POST /market/tickets/:ticketId/replies`
- `GET /market/tickets/options`
- `GET /merchant/stores/:storeSlug/support-tickets`
- `GET /merchant/stores/:storeSlug/support-tickets/:ticketId`
- `POST /merchant/stores/:storeSlug/support-tickets/:ticketId/attachments`
- `GET /merchant/stores/:storeSlug/support-tickets/:ticketId/attachments/:attachmentId`
- `POST /merchant/stores/:storeSlug/support-tickets/:ticketId/replies`
- `PUT /merchant/stores/:storeSlug/support-tickets/:ticketId/status`
- `GET /platform/market/support-tickets`
- `GET /platform/market/support-tickets/:ticketId`
- `GET /platform/market/support-tickets/:ticketId/attachments/:attachmentId`
- `POST /platform/market/support-tickets/:ticketId/close`
- `POST /platform/market/support-tickets/:ticketId/escalate`
- `POST /platform/market/support-tickets/:ticketId/replies`

## الجداول (4)

`store_orders`، `support_ticket_attachments`، `support_ticket_comments`، `support_tickets`

## الاختبارات

`pnpm market:support`، `pnpm market:support:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `tickets.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
