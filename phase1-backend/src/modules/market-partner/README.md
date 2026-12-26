# `market-partner`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — دخول التطبيق الشريك وروابط الدفع.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (7)

- `POST /market/checkout/:storeSlug/partner-link`
- `GET /market/me/partner`
- `DELETE /market/me/partner`
- `GET /market/partner-links/:linkId`
- `POST /market/partner/enter`
- `POST /partner/payment-links/complete`
- `POST /partner/refunds/complete`

## الجداول (4)

`checkout_tokens`، `partner_handoff_nonces`، `shopper_partner_links`، `shoppers`

## الاختبارات

`pnpm market:partner`، `pnpm market:partner:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `partner.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
