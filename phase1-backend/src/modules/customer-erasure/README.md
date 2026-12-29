# `customer-erasure`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

حذف الزبون حسابه: يُمحى من هو ويبقى ما اشترى (ق-420).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (6)

- `POST /market/me/erase`
- `POST /merchant/stores/:storeSlug/customers/:customerId/erase`
- `GET /merchant/stores/:storeSlug/privacy/erasure-requests`
- `POST /merchant/stores/:storeSlug/privacy/erasure-requests/:requestId/decline`
- `POST /store/:storeSlug/account/erase`
- `POST /store/:storeSlug/privacy/erasure-requests`

## الجداول (53)

`cart_items`، `checkout_tokens`، `customer_addresses`، `customer_erasure_requests`، `customer_erasures`، `customer_group_members`، `customer_sessions`، `customers`، `email_change_requests`، `inventory_reservations`، `market_app_feedback`، `market_carts`، `market_contact_messages`، `market_payments`، `merchants`، `meta_purchases`، `notification_complaints`، `notification_outbox`، `notification_unsubscribes`، `order_notes`، `order_prescriptions`، `order_ratings`، `order_status_events`، `order_tags`، `order_whatsapp_sends`، `password_reset_tokens`، `phone_codes`، `platform_owners`، `platform_staff`، `product_review_photos`، `product_reviews`، `push_subscriptions`، `return_requests`، `shopper_addresses`، `shopper_email_confirmations`، `shopper_favourite_products`، `shopper_followed_stores`، `shopper_inbox_reads`، `shopper_inbox_state`، `shopper_marketing_pushes`، `shopper_partner_links`، `shopper_sessions`، `shoppers`، `shopping_carts`، `staff`، `store_audit_events`، `store_orders`، `support_ticket_attachments`، `support_ticket_comments`، `support_tickets`، `verified_devices`، `wheel_wins`، `wishlist_items`

## الاختبارات

`pnpm customer-erasure:test`، `pnpm market-number:test`، `pnpm whatsapp:ready`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
