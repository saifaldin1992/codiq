# `platform-monitoring`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

مراقبة المنصّة للمالك: الضوء والأعطال والدخول والتنبيهات (ق-529).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (10)

- `GET /platform/monitoring/alerts`
- `PUT /platform/monitoring/alerts`
- `POST /platform/monitoring/alerts/test`
- `POST /platform/monitoring/announcements`
- `POST /platform/monitoring/announcements/:incidentId/over`
- `POST /platform/monitoring/devices/:sessionId/end`
- `POST /platform/monitoring/devices/end-others`
- `GET /platform/monitoring/light`
- `GET /platform/monitoring/sign-ins`
- `GET /platform/monitoring/status`

## الجداول (13)

`merchants`، `platform_alert_log`، `platform_alerts_off`، `platform_announcements`، `platform_backups`، `platform_faults`، `platform_health_alerts`، `platform_owner_sessions`، `platform_owners`، `platform_sign_in_tries`، `platform_staff`، `platform_staff_sessions`، `staff`

## الاختبارات

—

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
