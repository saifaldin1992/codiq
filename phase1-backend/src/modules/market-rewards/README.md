# `market-rewards`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — الكوبونات والنقاط والمستويات.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (11)

- `GET /market/coupons`
- `GET /market/coupons/:code`
- `POST /market/coupons/:code/claim`
- `GET /market/me/coupons`
- `GET /market/me/points`
- `POST /market/points/redeem`
- `GET /platform/market/coupons`
- `POST /platform/market/coupons`
- `PUT /platform/market/coupons/:couponId`
- `PUT /platform/market/coupons/:couponId/stores`
- `GET /platform/market/rewards/report`

## الجداول (7)

`ledger_entries`، `platform_coupon_stores`، `platform_coupons`، `shopper_coupons`، `shopper_points_entries`، `shoppers`، `stores`

## الاختبارات

`pnpm market:rewards`، `pnpm market:rewards:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `rewards.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
