# `web-vitals`

<!-- مولَّد: node tools/module-readmes.mjs — لا يُحرَّر باليد. الغرض في tools/units.mjs. -->

سرعة الصفحات عند الزوّار الحقيقيّين، بلا هويّة (ق-327).

كيف تُبنى الوحدة عموماً: [`../README.md`](../README.md). أين هي من الباقي: [`docs/CODE_MAP.md`](../../../../docs/CODE_MAP.md).

## المسارات (3)

- `GET /platform/vitals`
- `POST /public/client-errors`
- `POST /public/vitals`

## الجداول (1)

`web_vital_samples`

## الاختبارات

`pnpm web-vitals:test`

واحدٌ منها وحده: [`docs/DEBUGGING.md`](../../../../docs/DEBUGGING.md) §٤.

## أين تُضاف ميزة

- مسار جديد: `routes.ts` (الجلسة والصلاحيّة أوّلاً)، وجسمه مخطّط zod في `schema.ts`.
- منطقه: ملفّ `*.service.ts` في أعلى الوحدة — لا ملفّ بعد. وحدةٌ أخرى تصل إليه من هنا فقط (`pnpm deps:guard`).
- اختبار يفشل قبل وينجح بعد، يُشغَّل في CI (`pnpm ci:wiring`).
