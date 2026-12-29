# `store-webhooks`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

روابط Webhooks للمتجر (ق-331).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (5)

- `GET /merchant/stores/:storeSlug/webhooks`
- `POST /merchant/stores/:storeSlug/webhooks`
- `DELETE /merchant/stores/:storeSlug/webhooks/:webhookId`
- `POST /merchant/stores/:storeSlug/webhooks/:webhookId/enable`
- `POST /merchant/stores/:storeSlug/webhooks/:webhookId/ping`

## الجداول (3)

`notification_outbox`، `store_webhook_deliveries`، `store_webhooks`

## الاختبارات

`pnpm features-stopping:test`، `pnpm webhook-send:unit`، `pnpm webhooks:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
