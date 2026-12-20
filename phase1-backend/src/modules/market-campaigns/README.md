# `market-campaigns`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — الحملات والعروض بالساعة.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (14)

- `GET /market/campaigns/:slug`
- `GET /market/campaigns/live`
- `GET /merchant/stores/:storeSlug/market-campaigns`
- `POST /merchant/stores/:storeSlug/market-deals`
- `DELETE /merchant/stores/:storeSlug/market-deals/:dealId`
- `GET /platform/market/campaigns`
- `POST /platform/market/campaigns`
- `GET /platform/market/campaigns/:campaignId`
- `PUT /platform/market/campaigns/:campaignId`
- `PUT /platform/market/campaigns/:campaignId/days`
- `GET /platform/market/campaigns/:campaignId/deals`
- `POST /platform/market/campaigns/:campaignId/slots`
- `DELETE /platform/market/campaigns/:campaignId/slots/:slotId`
- `POST /platform/market/deals/:dealId/decision`

## الجداول (5)

`market_campaign_days`، `market_campaigns`، `market_deal_slots`، `market_deals`، `products`

## الاختبارات

`pnpm campaign-days:unit`، `pnpm market:campaigns`، `pnpm market:campaigns:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `campaigns.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
