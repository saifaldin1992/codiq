# `market-wheel`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

السوق — عجلة الجوائز.

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (15)

- `GET /market/wheel`
- `GET /market/wheel/board`
- `POST /market/wheel/spin`
- `GET /market/wheel/spins`
- `GET /market/wheel/wins`
- `POST /market/wheel/wins/:winId/claim`
- `PUT /platform/market/wheel-prizes/:prizeId`
- `POST /platform/market/wheel-wins/:winId/status`
- `GET /platform/market/wheel/support`
- `GET /platform/market/wheels`
- `POST /platform/market/wheels`
- `PUT /platform/market/wheels/:wheelId`
- `POST /platform/market/wheels/:wheelId/prizes`
- `GET /platform/market/wheels/:wheelId/report`
- `GET /platform/market/wheels/:wheelId/wins`

## الجداول (9)

`market_wheels`، `shopper_addresses`، `shopper_coupons`، `shopper_points_entries`، `shoppers`، `wheel_prizes`، `wheel_spin_grants`، `wheel_spins`، `wheel_wins`

## الاختبارات

`pnpm market:wheel`، `pnpm market:wheel:browser`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — `wheel.service.ts`. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
