# تقرير الدفعة ١٢ — الاختبارات

## الخلاصة

**٢٠٣ ملفّات اختبار** (~٧١ ألف سطر؛ السجلّ: [batch-12-tests.md](batch-12-tests.md)). لم تُقرأ سطراً سطراً — قراءةٌ كهذه لا تقول هل يمسك الاختبار الخطأ. بدلها ثلاث أدوات تسأل السؤالين اللذين طرحتهما الخطّة مباشرةً: **هل يُشغَّل؟ هل يمسك ما يدّعيه؟ هل يترك حالة؟**

| الدرجة | العدد | النتائج |
|---|---|---|
| مهمّ | ٣ | ت-١ اختبارٌ لا يشغّله CI (`pc1` — حماية رقم الدعم المنشور). ت-٢ **٨ من ١١ سطراً حرجاً كُسرت عمداً ولم يلحظها اختبار** — منها عكسٌ ماليّ مزدوج كتبه السباق فعلاً. ت-٣ أربعة اختبارات تترك إعدادات المنصّة المشتركة متغيّرة (منها خطّة `growth` بسعر آخر لكلّ ما بعدها) |

| الأداة | ما وجدت | ما صار |
|---|---|---|
| تتبّع خطوات CI | `pc1` بلا خطوة | خطوة، وحارس `ci-wiring` |
| الكسر المتعمَّد (١١ سطراً: مال، مخزون، أمان، ترتيب) | ٨ نجت | الثمانية تُسقط اختباراً الآن، جُرّب كلٌّ بإعادة كسره |
| بصمة الجداول المشتركة بعد كلّ خطوة من ٢١٤ | ٤ تسريبات | كلّ واحد يستعيد ويتحقّق؛ تعطيل الاستعادة يُسقطه |

**أخطر ما ظهر:** حذف قفل العكس اليدويّ (إصلاح الدفعة ٢) لم يُسقط اختباراً، والسباق كتب فعلاً عكسَين للطلب نفسه — المال يُطرح من التاجر مرّتين. صار الاختبار يرسل نقرتين معاً، **وفهرس فريد جزئيّ** يجعل القاعدة ترفض العكس الثاني مهما فعل الكود (`20261129100000_one_reversal_per_order`).

**نمطان وراء الناجين:** اختبارٌ يحسب المتوقَّع بالصيغة نفسها التي يفحصها (`Math.round(...)` في الاختبار)، وحالات حدّ لا يسأل عنها أحد (المرّة الثانية، اليوم السادس عشر، الطلب المُعاد مبلغه، المخزون الذي نفد أثناء الطريق).

**الإغلاق:** CI كامل محلّياً على قاعدة جديدة من الهجرات — انظر [batch-13-report.md](batch-13-report.md) (تشغيل واحد يغلق ١٢ و١٣).

**الكومِتات:** ١٠ · **الملفّات:** ٢٢ · **أسطر أُضيفت:** ١٬٠٩٩ · **أسطر حُذفت:** ٢٢٢

المدى: `a068734..9913255` — أعيد توليده بـ `node tools/review-report.mjs --from a068734 --to 9913255 …`

## a068734 — test(ci): every test file is run by CI — pc1 was not

التاريخ: 2026-11-28

> Review batch 12. pc1.platform-contact.integration.mjs had a script and no CI
> step: the only proof that a platform-staff supervisor holding all nine
> permission codes cannot repoint the platform's published support number, and
> that the owner's password survives an email change, ran on no push. An
> earlier audit named it; nothing stopped the next one.
> ci-wiring.guard.mjs (pnpm ci:wiring) follows every CI step and the package
> scripts it runs, and imports between tests: it failed naming pc1 before the
> new step, passes after. A file run by hand on purpose is listed with why
> (perf-index-evidence, which produces the plans keyset-index reads).

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 6 | 0 | — ← 602–604، — ← 800–802 |
| `docs/GUARDS_AND_RATCHETS.md` | عُدّل | 1 | 0 | — ← 119 |
| `package.json` | عُدّل | 1 | 0 | — ← 173 |
| `phase1-backend/tests/ci-wiring.guard.mjs` | أُضيف | 65 | 0 | — ← 1–65 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index db104ef..4119fff 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -601,2 +601,5 @@ jobs:
         run: pnpm docs:fresh
+
+      - name: Guard — every test file in the repository is run by CI (review batch 12)
+        run: pnpm ci:wiring
       - name: Integration — a rate limit whose key the caller chooses is not a limit (ق-194)
@@ -796,2 +799,5 @@ jobs:
 
+      - name: "Integration — PC-1 platform contact and the owner's sign-in email (review batch 12)"
+        run: pnpm pc1:test
+
       - name: "Guard — a new ledger entry type must not subtract by default"
diff --git a/docs/GUARDS_AND_RATCHETS.md b/docs/GUARDS_AND_RATCHETS.md
index bc36e3f..eba8c03 100644
--- a/docs/GUARDS_AND_RATCHETS.md
+++ b/docs/GUARDS_AND_RATCHETS.md
@@ -118,2 +118,3 @@
 | `paged-screens` | `pnpm paged:screens` — كلّ شاشة تقرأ قائمةً مقسّمة إلى صفحات (حسب وثيقة الواجهة) تتجاوز صفحتها الأولى: «تحميل المزيد» أو كلّ الصفحات لمنتقٍ، عبر `client/src/lib/paged-list.ts`؛ والاستثناء مكتوب السبب (مراجعة الدفعة ٧، ت-٤) |
+| `ci-wiring` | `pnpm ci:wiring` — كلّ ملفّ اختبار في `phase1-backend/tests` يشغّله CI: خطوةٌ تسمّيه، أو سكربتٌ تشغّله خطوة، أو اختبارٌ يشغّله CI يستورده؛ وما يُشغَّل باليد مكتوب السبب (مراجعة الدفعة ١٢، وُجد `pc1` بلا خطوة) |
 | `inline-components` | `pnpm inline:components` — لا مكوّن يُعرَّف داخل جسم مكوّن آخر، وإلّا أُعيد تركيبه مع كلّ عرض وضاع ما كُتب فيه (مراجعة الدفعة ٧، ت-٦) |
diff --git a/package.json b/package.json
index c19f911..adc0af0 100644
--- a/package.json
+++ b/package.json
@@ -172,2 +172,3 @@
     "docs:fresh": "node phase1-backend/tests/docs-freshness.guard.mjs",
+    "ci:wiring": "node phase1-backend/tests/ci-wiring.guard.mjs",
     "ratelimit:key": "node --import tsx phase1-backend/tests/rate-limit-key.integration.mjs",
diff --git a/phase1-backend/tests/ci-wiring.guard.mjs b/phase1-backend/tests/ci-wiring.guard.mjs
new file mode 100644
index 0000000..4c7a4d2
--- /dev/null
+++ b/phase1-backend/tests/ci-wiring.guard.mjs
@@ -0,0 +1,65 @@
+/**
+ * Review batch 12 — every test file in the repository is run by CI.
+ *
+ * Found in batch 12: `pc1.platform-contact.integration.mjs` had a `pc1:test` script and no CI
+ * step, so the only proof that a platform-staff supervisor holding all nine permission codes
+ * cannot repoint the platform's published support number (and that the owner's password
+ * survives an email change) ran on no push. An earlier audit had named it
+ * (`AUDIT_FINDINGS_PHASES_11-20.md`); nothing stopped the next one.
+ *
+ * The test: every `phase1-backend/tests/*.mjs` is named by a CI step, or by a package script
+ * a CI step runs (followed through `pnpm x` chains), or imported by a test that is. A file run
+ * on purpose by hand only says so in `BY_HAND` with why.
+ */
+import assert from "node:assert/strict";
+import fs from "node:fs";
+import path from "node:path";
+import { fileURLToPath } from "node:url";
+
+const HERE = path.dirname(fileURLToPath(import.meta.url));
+const ROOT = path.resolve(HERE, "..", "..");
+const scripts = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts;
+const ci = fs.readFileSync(path.join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
+
+/** Files that are run by hand, and why. */
+const BY_HAND = new Map([
+  [
+    "perf-index-evidence.mjs",
+    "produces the plans `keyset-index.guard` reads; run when an index changes (pnpm perf:evidence)",
+  ],
+]);
+
+const PNPM = /pnpm (?:run |-s )?([\w:.-]+)/g;
+const reached = new Set();
+const pending = [...ci.matchAll(PNPM)].map((match) => match[1]);
+while (pending.length) {
+  const name = pending.pop();
+  if (reached.has(name) || !scripts[name]) continue;
+  reached.add(name);
+  for (const match of scripts[name].matchAll(PNPM)) pending.push(match[1]);
+}
+const run = ci + [...reached].map((name) => scripts[name]).join("\n");
+
+const files = fs.readdirSync(HERE).filter((name) => name.endsWith(".mjs"));
+const ran = new Set(files.filter((name) => run.includes(name)));
+// a file imported by a test that runs, runs with it
+for (let grew = true; grew; ) {
+  grew = false;
+  for (const name of files) {
+    if (ran.has(name)) continue;
+    const importer = [...ran].find((other) =>
+      fs.readFileSync(path.join(HERE, other), "utf8").includes(`./${name}`)
+    );
+    if (importer) {
+      ran.add(name);
+      grew = true;
+    }
+  }
+}
+
+const unrun = files.filter((name) => !ran.has(name) && !BY_HAND.has(name));
+assert.deepEqual(unrun, [], `Test files CI never runs:\n  ${unrun.join("\n  ")}`);
+const stale = [...BY_HAND.keys()].filter((name) => !files.includes(name) || ran.has(name));
+assert.deepEqual(stale, [], `BY_HAND names a file that is gone or now runs in CI: ${stale}`);
+
+console.log(JSON.stringify({ suite: "ci-wiring", status: "passed", files: files.length }));
```

</details>

## 50532a3 — docs(review): open the batch 12 log — every test file, and the three tools that review them

التاريخ: 2026-11-28

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-12-tests.md` | أُضيف | 218 | 0 | — ← 1–218 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
new file mode 100644
index 0000000..26a8a2a
--- /dev/null
+++ b/docs/review/batch-12-tests.md
@@ -0,0 +1,218 @@
+# سجلّ الدفعة ١٢ — الاختبارات
+
+النطاق (الخطّة §٣، الدفعة ١٢): `phase1-backend/tests/**` — هل يتحقّق كلّ اختبار ممّا يدّعيه؟ هل يترك حالةً تؤثّر في غيره؟
+
+الطريقة، بثلاث أدوات لا بالقراءة وحدها:
+
+1. **هل يُشغَّل أصلاً؟** حارس `ci-wiring` يتتبّع كلّ خطوة CI وسكربتاتها واستيراد الاختبارات بعضها بعضاً.
+2. **هل يتحقّق ممّا يدّعيه؟** كسرٌ متعمَّد لسطر حرج واحد في كلّ مرّة (مال، مخزون، أمان، ترتيب المتاجر)، ثمّ تشغيل الاختبارات التي تذكره: إن نجحت والكود مكسور فالاختبار لا يتحقّق ممّا يدّعيه.
+3. **هل يترك حالة؟** بصمة (md5) لجداول إعداد المنصّة المشتركة بعد كلّ خطوة CI: الخطوة التي تغيّر جدولاً مشتركاً ولا تعيده مرشّحة، وتُقرأ.
+
+| الملفّ | الأسطر | قُرئ في | النتائج |
+|---|---|---|---|
+| `phase1-backend/tests/api-edge.integration.mjs` | 111 | — | قيد المراجعة |
+| `phase1-backend/tests/apiv1.integration.mjs` | 284 | — | قيد المراجعة |
+| `phase1-backend/tests/availability.integration.mjs` | 699 | — | قيد المراجعة |
+| `phase1-backend/tests/availability.unit.mjs` | 305 | — | قيد المراجعة |
+| `phase1-backend/tests/backup-recovery.guard.mjs` | 375 | — | قيد المراجعة |
+| `phase1-backend/tests/baghdad-time.guard.mjs` | 100 | — | قيد المراجعة |
+| `phase1-backend/tests/brand-name.guard.mjs` | 107 | — | قيد المراجعة |
+| `phase1-backend/tests/capability-registry.guard.mjs` | 179 | — | قيد المراجعة |
+| `phase1-backend/tests/category-hierarchy.integration.mjs` | 506 | — | قيد المراجعة |
+| `phase1-backend/tests/cd1.integration.mjs` | 1011 | — | قيد المراجعة |
+| `phase1-backend/tests/cd2.integration.mjs` | 977 | — | قيد المراجعة |
+| `phase1-backend/tests/cd3.integration.mjs` | 432 | — | قيد المراجعة |
+| `phase1-backend/tests/cd5.integration.mjs` | 934 | — | قيد المراجعة |
+| `phase1-backend/tests/checkout-payload.guard.mjs` | 120 | — | قيد المراجعة |
+| `phase1-backend/tests/ci-wiring.guard.mjs` | 59 | — | قيد المراجعة |
+| `phase1-backend/tests/ci-workflow.guard.mjs` | 78 | — | قيد المراجعة |
+| `phase1-backend/tests/client-ip.unit.mjs` | 99 | — | قيد المراجعة |
+| `phase1-backend/tests/column-round-trip.guard.mjs` | 148 | — | قيد المراجعة |
+| `phase1-backend/tests/complaints-webhook.integration.mjs` | 308 | — | قيد المراجعة |
+| `phase1-backend/tests/compression.guard.mjs` | 187 | — | قيد المراجعة |
+| `phase1-backend/tests/config.integration.mjs` | 483 | — | قيد المراجعة |
+| `phase1-backend/tests/config.unit.mjs` | 201 | — | قيد المراجعة |
+| `phase1-backend/tests/contract.list-envelope.integration.mjs` | 608 | — | قيد المراجعة |
+| `phase1-backend/tests/cookie-secure-check.mjs` | 168 | — | قيد المراجعة |
+| `phase1-backend/tests/copy-tone.guard.mjs` | 322 | — | قيد المراجعة |
+| `phase1-backend/tests/csrf-origin.guard.mjs` | 87 | — | قيد المراجعة |
+| `phase1-backend/tests/customer-block.integration.mjs` | 279 | — | قيد المراجعة |
+| `phase1-backend/tests/database-url.unit.mjs` | 107 | — | قيد المراجعة |
+| `phase1-backend/tests/delivery-cod.integration.mjs` | 480 | — | قيد المراجعة |
+| `phase1-backend/tests/demo-mode.integration.mjs` | 717 | — | قيد المراجعة |
+| `phase1-backend/tests/docs-freshness.guard.mjs` | 209 | — | قيد المراجعة |
+| `phase1-backend/tests/domain-events.integration.mjs` | 167 | — | قيد المراجعة |
+| `phase1-backend/tests/env-preflight.unit.mjs` | 433 | — | قيد المراجعة |
+| `phase1-backend/tests/fk-index.integration.mjs` | 48 | — | قيد المراجعة |
+| `phase1-backend/tests/fk-store.integration.mjs` | 130 | — | قيد المراجعة |
+| `phase1-backend/tests/frozen-clock.guard.mjs` | 119 | — | قيد المراجعة |
+| `phase1-backend/tests/governorates.unit.mjs` | 156 | — | قيد المراجعة |
+| `phase1-backend/tests/graceful-shutdown.unit.mjs` | 238 | — | قيد المراجعة |
+| `phase1-backend/tests/guest-checkout.integration.mjs` | 568 | — | قيد المراجعة |
+| `phase1-backend/tests/http-mail.unit.mjs` | 226 | — | قيد المراجعة |
+| `phase1-backend/tests/identity-boundary.unit.mjs` | 121 | — | قيد المراجعة |
+| `phase1-backend/tests/image-embedding.unit.mjs` | 72 | — | قيد المراجعة |
+| `phase1-backend/tests/image-upload-atomic.integration.mjs` | 204 | — | قيد المراجعة |
+| `phase1-backend/tests/image-variants.unit.mjs` | 257 | — | قيد المراجعة |
+| `phase1-backend/tests/inline-components.guard.mjs` | 52 | — | قيد المراجعة |
+| `phase1-backend/tests/inventory-cas.integration.mjs` | 295 | — | قيد المراجعة |
+| `phase1-backend/tests/inventory-movements.integration.mjs` | 267 | — | قيد المراجعة |
+| `phase1-backend/tests/keys-rotation-check.mjs` | 315 | — | قيد المراجعة |
+| `phase1-backend/tests/keyset-index.guard.mjs` | 469 | — | قيد المراجعة |
+| `phase1-backend/tests/ledger-sign.guard.mjs` | 127 | — | قيد المراجعة |
+| `phase1-backend/tests/list-cursor.unit.mjs` | 229 | — | قيد المراجعة |
+| `phase1-backend/tests/list-envelope.guard.mjs` | 355 | — | قيد المراجعة |
+| `phase1-backend/tests/logging.guard.mjs` | 530 | — | قيد المراجعة |
+| `phase1-backend/tests/login-counter.guard.mjs` | 86 | — | قيد المراجعة |
+| `phase1-backend/tests/logout-reachable.guard.mjs` | 98 | — | قيد المراجعة |
+| `phase1-backend/tests/loyalty-mirror.guard.mjs` | 95 | — | قيد المراجعة |
+| `phase1-backend/tests/mail-probe.unit.mjs` | 175 | — | قيد المراجعة |
+| `phase1-backend/tests/maintenance.integration.mjs` | 931 | — | قيد المراجعة |
+| `phase1-backend/tests/market-account.browser-acceptance.mjs` | 242 | — | قيد المراجعة |
+| `phase1-backend/tests/market-account.integration.mjs` | 446 | — | قيد المراجعة |
+| `phase1-backend/tests/market-campaigns.browser-acceptance.mjs` | 229 | — | قيد المراجعة |
+| `phase1-backend/tests/market-campaigns.integration.mjs` | 568 | — | قيد المراجعة |
+| `phase1-backend/tests/market-cart.browser-acceptance.mjs` | 274 | — | قيد المراجعة |
+| `phase1-backend/tests/market-cart.integration.mjs` | 562 | — | قيد المراجعة |
+| `phase1-backend/tests/market-catalog.browser-acceptance.mjs` | 224 | — | قيد المراجعة |
+| `phase1-backend/tests/market-catalog.integration.mjs` | 621 | — | قيد المراجعة |
+| `phase1-backend/tests/market-error-text.unit.mjs` | 35 | — | قيد المراجعة |
+| `phase1-backend/tests/market-foundation.integration.mjs` | 183 | — | قيد المراجعة |
+| `phase1-backend/tests/market-help.browser-acceptance.mjs` | 315 | — | قيد المراجعة |
+| `phase1-backend/tests/market-help.integration.mjs` | 610 | — | قيد المراجعة |
+| `phase1-backend/tests/market-home.browser-acceptance.mjs` | 240 | — | قيد المراجعة |
+| `phase1-backend/tests/market-home.integration.mjs` | 549 | — | قيد المراجعة |
+| `phase1-backend/tests/market-map.browser-acceptance.mjs` | 219 | — | قيد المراجعة |
+| `phase1-backend/tests/market-map.integration.mjs` | 251 | — | قيد المراجعة |
+| `phase1-backend/tests/market-orders.browser-acceptance.mjs` | 267 | — | قيد المراجعة |
+| `phase1-backend/tests/market-orders.integration.mjs` | 545 | — | قيد المراجعة |
+| `phase1-backend/tests/market-partner.browser-acceptance.mjs` | 209 | — | قيد المراجعة |
+| `phase1-backend/tests/market-partner.integration.mjs` | 490 | — | قيد المراجعة |
+| `phase1-backend/tests/market-payments.browser-acceptance.mjs` | 245 | — | قيد المراجعة |
+| `phase1-backend/tests/market-payments.integration.mjs` | 636 | — | قيد المراجعة |
+| `phase1-backend/tests/market-reels.browser-acceptance.mjs` | 300 | — | قيد المراجعة |
+| `phase1-backend/tests/market-reels.integration.mjs` | 446 | — | قيد المراجعة |
+| `phase1-backend/tests/market-rewards.browser-acceptance.mjs` | 269 | — | قيد المراجعة |
+| `phase1-backend/tests/market-rewards.integration.mjs` | 505 | — | قيد المراجعة |
+| `phase1-backend/tests/market-score.unit.mjs` | 172 | — | قيد المراجعة |
+| `phase1-backend/tests/market-shell.browser-acceptance.mjs` | 143 | — | قيد المراجعة |
+| `phase1-backend/tests/market-stores.browser-acceptance.mjs` | 269 | — | قيد المراجعة |
+| `phase1-backend/tests/market-stores.integration.mjs` | 542 | — | قيد المراجعة |
+| `phase1-backend/tests/market-support.browser-acceptance.mjs` | 344 | — | قيد المراجعة |
+| `phase1-backend/tests/market-support.integration.mjs` | 541 | — | قيد المراجعة |
+| `phase1-backend/tests/market-visual.browser-acceptance.mjs` | 291 | — | قيد المراجعة |
+| `phase1-backend/tests/market-visual.integration.mjs` | 326 | — | قيد المراجعة |
+| `phase1-backend/tests/market-wheel.browser-acceptance.mjs` | 178 | — | قيد المراجعة |
+| `phase1-backend/tests/market-wheel.integration.mjs` | 597 | — | قيد المراجعة |
+| `phase1-backend/tests/marketing-recipient-cap.integration.mjs` | 181 | — | قيد المراجعة |
+| `phase1-backend/tests/md1.integration.mjs` | 2091 | — | قيد المراجعة |
+| `phase1-backend/tests/md3.integration.mjs` | 461 | — | قيد المراجعة |
+| `phase1-backend/tests/md6.integration.mjs` | 408 | — | قيد المراجعة |
+| `phase1-backend/tests/merchant-home.integration.mjs` | 290 | — | قيد المراجعة |
+| `phase1-backend/tests/merchant-screens.guard.mjs` | 57 | — | قيد المراجعة |
+| `phase1-backend/tests/merchant-suspension.integration.mjs` | 512 | — | قيد المراجعة |
+| `phase1-backend/tests/messaging-caps.integration.mjs` | 219 | — | قيد المراجعة |
+| `phase1-backend/tests/migration-rehearsal.integration.mjs` | 184 | — | قيد المراجعة |
+| `phase1-backend/tests/module-registry.unit.mjs` | 108 | — | قيد المراجعة |
+| `phase1-backend/tests/oldest-first-list.unit.mjs` | 29 | — | قيد المراجعة |
+| `phase1-backend/tests/openapi.guard.mjs` | 337 | — | قيد المراجعة |
+| `phase1-backend/tests/order-export.unit.mjs` | 24 | — | قيد المراجعة |
+| `phase1-backend/tests/order-money.guard.mjs` | 214 | — | قيد المراجعة |
+| `phase1-backend/tests/order-transitions-mirror.guard.mjs` | 105 | — | قيد المراجعة |
+| `phase1-backend/tests/outcome-vocabulary.guard.mjs` | 112 | — | قيد المراجعة |
+| `phase1-backend/tests/owner-bootstrap.integration.mjs` | 122 | — | قيد المراجعة |
+| `phase1-backend/tests/owner-surface.guard.mjs` | 108 | — | قيد المراجعة |
+| `phase1-backend/tests/p27-brand.integration.mjs` | 911 | — | قيد المراجعة |
+| `phase1-backend/tests/paged-screens.guard.mjs` | 150 | — | قيد المراجعة |
+| `phase1-backend/tests/password-hash.unit.mjs` | 166 | — | قيد المراجعة |
+| `phase1-backend/tests/password-mirror.guard.mjs` | 220 | — | قيد المراجعة |
+| `phase1-backend/tests/password-policy-check.mjs` | 197 | — | قيد المراجعة |
+| `phase1-backend/tests/payment-methods.integration.mjs` | 260 | — | قيد المراجعة |
+| `phase1-backend/tests/pc1.platform-contact.integration.mjs` | 673 | — | قيد المراجعة |
+| `phase1-backend/tests/perf-budget.guard.mjs` | 100 | — | قيد المراجعة |
+| `phase1-backend/tests/perf-index-evidence.mjs` | 478 | — | قيد المراجعة |
+| `phase1-backend/tests/pg1.integration.mjs` | 393 | — | قيد المراجعة |
+| `phase1-backend/tests/pg2.browser-acceptance.mjs` | 624 | — | قيد المراجعة |
+| `phase1-backend/tests/pg2.integration.mjs` | 2465 | — | قيد المراجعة |
+| `phase1-backend/tests/pg3.integration.mjs` | 709 | — | قيد المراجعة |
+| `phase1-backend/tests/pg6.arabic-search.integration.mjs` | 735 | — | قيد المراجعة |
+| `phase1-backend/tests/phase10.composite-server.runtime.mjs` | 156 | — | قيد المراجعة |
+| `phase1-backend/tests/phase13.browser-flow.mjs` | 131 | — | قيد المراجعة |
+| `phase1-backend/tests/phase14.browser-acceptance.mjs` | 327 | — | قيد المراجعة |
+| `phase1-backend/tests/phase15.browser-acceptance.mjs` | 231 | — | قيد المراجعة |
+| `phase1-backend/tests/phase16.browser-acceptance.mjs` | 186 | — | قيد المراجعة |
+| `phase1-backend/tests/phase17.browser-acceptance.mjs` | 283 | — | قيد المراجعة |
+| `phase1-backend/tests/phase19a.sessions.integration.mjs` | 355 | — | قيد المراجعة |
+| `phase1-backend/tests/phase19b.owner-totp.integration.mjs` | 437 | — | قيد المراجعة |
+| `phase1-backend/tests/phase19c.password-change.integration.mjs` | 340 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20a.browser-acceptance.mjs` | 429 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20a.variants.integration.mjs` | 701 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b.browser-acceptance.mjs` | 515 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b1.integration.mjs` | 1207 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b2.integration.mjs` | 953 | — | قيد المراجعة |
+| `phase1-backend/tests/phase20b3.integration.mjs` | 810 | — | قيد المراجعة |
+| `phase1-backend/tests/phase6.browser-flow.mjs` | 140 | — | قيد المراجعة |
+| `phase1-backend/tests/phase7.browser-flow.mjs` | 184 | — | قيد المراجعة |
+| `phase1-backend/tests/phase7.product-management.integration.mjs` | 643 | — | قيد المراجعة |
+| `phase1-backend/tests/phase8a.order-lifecycle.integration.mjs` | 355 | — | قيد المراجعة |
+| `phase1-backend/tests/phase8b.browser-acceptance.mjs` | 458 | — | قيد المراجعة |
+| `phase1-backend/tests/phase9a.storefront.integration.mjs` | 1289 | — | قيد المراجعة |
+| `phase1-backend/tests/phase9b.browser-acceptance.mjs` | 562 | — | قيد المراجعة |
+| `phase1-backend/tests/phase9b.cookie-session.acceptance.mjs` | 258 | — | قيد المراجعة |
+| `phase1-backend/tests/phone-normalisation.unit.mjs` | 127 | — | قيد المراجعة |
+| `phase1-backend/tests/plans-management.integration.mjs` | 518 | — | قيد المراجعة |
+| `phase1-backend/tests/platform-health.integration.mjs` | 193 | — | قيد المراجعة |
+| `phase1-backend/tests/platform-nav.guard.mjs` | 168 | — | قيد المراجعة |
+| `phase1-backend/tests/pos-offline.browser-acceptance.mjs` | 581 | — | قيد المراجعة |
+| `phase1-backend/tests/pos-race.integration.mjs` | 212 | — | قيد المراجعة |
+| `phase1-backend/tests/pos.browser-acceptance.mjs` | 629 | — | قيد المراجعة |
+| `phase1-backend/tests/pos.integration.mjs` | 1088 | — | قيد المراجعة |
+| `phase1-backend/tests/pr1.browser-acceptance.mjs` | 331 | — | قيد المراجعة |
+| `phase1-backend/tests/pr1.password-recovery.integration.mjs` | 1049 | — | قيد المراجعة |
+| `phase1-backend/tests/price-label.unit.mjs` | 20 | — | قيد المراجعة |
+| `phase1-backend/tests/ps1.browser-acceptance.mjs` | 263 | — | قيد المراجعة |
+| `phase1-backend/tests/ps1.platform-staff.integration.mjs` | 1470 | — | قيد المراجعة |
+| `phase1-backend/tests/public-bytes-cache.guard.mjs` | 135 | — | قيد المراجعة |
+| `phase1-backend/tests/public-rails.integration.mjs` | 288 | — | قيد المراجعة |
+| `phase1-backend/tests/rate-limit-key.integration.mjs` | 233 | — | قيد المراجعة |
+| `phase1-backend/tests/ready-endpoint.integration.mjs` | 150 | — | قيد المراجعة |
+| `phase1-backend/tests/rehearsal.e2e.mjs` | 330 | — | قيد المراجعة |
+| `phase1-backend/tests/restore-args.unit.mjs` | 102 | — | قيد المراجعة |
+| `phase1-backend/tests/retention.integration.mjs` | 948 | — | قيد المراجعة |
+| `phase1-backend/tests/review-fixes.integration.mjs` | 459 | — | قيد المراجعة |
+| `phase1-backend/tests/ri1.return-inspection.integration.mjs` | 654 | — | قيد المراجعة |
+| `phase1-backend/tests/schema-fields-sent.guard.mjs` | 92 | — | قيد المراجعة |
+| `phase1-backend/tests/search-mirror.guard.mjs` | 337 | — | قيد المراجعة |
+| `phase1-backend/tests/security-headers.guard.mjs` | 580 | — | قيد المراجعة |
+| `phase1-backend/tests/security-pass.acceptance.mjs` | 559 | — | قيد المراجعة |
+| `phase1-backend/tests/sentry-scrub.unit.mjs` | 162 | — | قيد المراجعة |
+| `phase1-backend/tests/serializable-retry.unit.mjs` | 227 | — | قيد المراجعة |
+| `phase1-backend/tests/store-banners.integration.mjs` | 401 | — | قيد المراجعة |
+| `phase1-backend/tests/storefront-config.guard.mjs` | 118 | — | قيد المراجعة |
+| `phase1-backend/tests/storefront-config.integration.mjs` | 635 | — | قيد المراجعة |
+| `phase1-backend/tests/storefront-routes.guard.mjs` | 89 | — | قيد المراجعة |
+| `phase1-backend/tests/surface.guard.mjs` | 366 | — | قيد المراجعة |
+| `phase1-backend/tests/sw-precache.guard.mjs` | 164 | — | قيد المراجعة |
+| `phase1-backend/tests/template-residue.guard.mjs` | 135 | — | قيد المراجعة |
+| `phase1-backend/tests/theme-tokens.guard.mjs` | 97 | — | قيد المراجعة |
+| `phase1-backend/tests/totp-qr.unit.mjs` | 75 | — | قيد المراجعة |
+| `phase1-backend/tests/totp-rfc-check.mjs` | 34 | — | قيد المراجعة |
+| `phase1-backend/tests/trial-expiry.integration.mjs` | 327 | — | قيد المراجعة |
+| `phase1-backend/tests/ui-conventions.guard.mjs` | 64 | — | قيد المراجعة |
+| `phase1-backend/tests/upload-limits.guard.mjs` | 158 | — | قيد المراجعة |
+| `phase1-backend/tests/validation-adoption.guard.mjs` | 100 | — | قيد المراجعة |
+| `phase1-backend/tests/wa1.whatsapp-manual.integration.mjs` | 497 | — | قيد المراجعة |
+| `phase1-backend/tests/worker-scheduling.unit.mjs` | 280 | — | قيد المراجعة |
+| `phase1-backend/tests/worker-timers.guard.mjs` | 94 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/child-process.mjs` | 28 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/deleted-leak-guard.ts` | 338 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/fake-notification-provider.ts` | 46 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/login-timing.ts` | 91 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/own-provisioned-password.ts` | 55 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/own-staff-password.ts` | 60 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/plan-terms.ts` | 28 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/register-merchant.ts` | 61 | — | قيد المراجعة |
+| `phase1-backend/tests/helpers/test-database-guard.ts` | 39 | — | قيد المراجعة |
+
+## النتائج
+
```

</details>

## 188554e — test(db): the store-match ledger probe builds its own rows

التاريخ: 2026-11-28

> In the full CI run fk:store found no order to probe: the suites before it
> leave an empty database. The probe now creates, inside a rolled-back
> transaction, a merchant with two stores and an order in the second, and
> writes a ledger line for the first naming it — refused by the guard. The
> copy-based tries stay, as a report: they depend on what rows exist.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `phase1-backend/tests/fk-store.integration.mjs` | عُدّل | 20 | 8 | 113–118 ← 113–131، 121 ← 134، 132 ← — |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/phase1-backend/tests/fk-store.integration.mjs b/phase1-backend/tests/fk-store.integration.mjs
index 477457c..2a40775 100644
--- a/phase1-backend/tests/fk-store.integration.mjs
+++ b/phase1-backend/tests/fk-store.integration.mjs
@@ -112,11 +112,24 @@ for (const key of keys) {
 }
-// The money key gets a probe of its own, so it never depends on a ledger row to copy: a line
-// for one store that names another store's order.
-const ledgerProbe = `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd,
-    delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
-  SELECT s.id, o.id, 'order_completed', 0, 0, 0, 0, 'probe'
-    FROM store_orders o JOIN stores s ON s.id <> o.store_id LIMIT 1`;
+// The money key gets a probe of its own, so it never depends on rows other suites left: inside a
+// transaction that is rolled back, two stores of one merchant, an order in the second, and a
+// ledger line for the first that names it.
+const tag = `fkstore${Date.now()}`;
+const [merchant, storeA, storeB, order] = ["a1", "b1", "b2", "c1"].map(
+  (end) => `00000000-0000-4000-8000-0000000000${end}`
+);
+const ledgerProbe = [
+  `INSERT INTO merchants (id, email, password_hash, business_name)
+     VALUES ('${merchant}', '${tag}@example.test', 'x', 'probe')`,
+  `INSERT INTO stores (id, merchant_id, name, slug, default_subdomain)
+     VALUES ('${storeA}', '${merchant}', 'a', '${tag}-a', '${tag}-a'),
+            ('${storeB}', '${merchant}', 'b', '${tag}-b', '${tag}-b')`,
+  `INSERT INTO store_orders (id, store_id, order_number, status, customer_name, total_iqd)
+     VALUES ('${order}', '${storeB}', '${tag}', 'new', 'probe', 0)`,
+  `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd,
+     delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
+   VALUES ('${storeA}', '${order}', 'order_completed', 0, 0, 0, 0, 'probe')`,
+];
 await assert.rejects(
   prisma.$transaction(async (tx) => {
-    assert.equal(await tx.$executeRawUnsafe(ledgerProbe), 1, "two stores and an order to probe");
+    for (const sql of ledgerProbe) await tx.$executeRawUnsafe(sql);
     throw ROLLBACK;
@@ -131,3 +144,2 @@ assert.deepEqual(
 );
-assert.ok(refused.length >= 4, `the refusal was tried on a few keys (${refused.join(", ")})`);
```

</details>

## 37e9a7d — fix(db): the money and state columns refuse what the code never writes

التاريخ: 2026-11-29

> Three ledger amounts had no CHECK: a line holds magnitudes (its type says
> which way the money goes, a return subtracts the completion's amounts), so a
> negative one is subtracted twice, and the table is append-only. The
> instalment fee likewise, and store_orders.payment_status was free text.
> The status list is the six values checkout, the card and refund paths write,
> the same six the merchant dashboard labels. A first draft listed four; the
> delivery suite refused it (instalments) — two test fixtures wrote "pending",
> which the app never writes, and now write the real default "unpaid".
> NOT VALID, so old rows never block a deploy. db-checks.integration.mjs builds
> a merchant, store and order inside a rolled-back transaction and writes each
> forbidden value: all four were accepted before the migration, refused after.
> A suspected missing lowercase check on platform staff emails was dropped:
> a trigger already lowercases it, as on every account table.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 797–799 |
| `docs/PROJECT_STATE.md` | عُدّل | 1 | 1 | 39 ← 39 |
| `docs/review/batch-11-database.md` | عُدّل | 16 | 0 | — ← 135–150 |
| `package.json` | عُدّل | 1 | 0 | — ← 102 |
| `phase1-backend/tests/contract.list-envelope.integration.mjs` | عُدّل | 2 | 2 | 288 ← 288، 558 ← 558 |
| `phase1-backend/tests/db-checks.integration.mjs` | أُضيف | 105 | 0 | — ← 1–105 |
| `phase1-backend/tests/delivery-cod.integration.mjs` | عُدّل | 1 | 1 | 136 ← 136 |
| `prisma/migrations/20261129090000_money_and_state_checks/migration.sql` | أُضيف | 28 | 0 | — ← 1–28 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index 4119fff..0110c42 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -796,2 +796,5 @@ jobs:
 
+      - name: "Integration — review batch 11: money and state columns refuse what the code never writes"
+        run: pnpm db:checks
+
       - name: "Integration — 19-ب (ق-143) platform staff: identity, permissions, audit"
diff --git a/docs/PROJECT_STATE.md b/docs/PROJECT_STATE.md
index 760efc6..048829e 100644
--- a/docs/PROJECT_STATE.md
+++ b/docs/PROJECT_STATE.md
@@ -38,3 +38,3 @@
 |---|---|
-| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٧ هجرة** في المستودع حتى `20261128100000_store_match_guards` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
+| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٨ هجرة** في المستودع حتى `20261129090000_money_and_state_checks` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
 | الهويات | **خمس هويات جلسات منفصلة**: `platform_owner` · `platform_staff` · `merchant` · `staff` · `customer` — وكل تبديل هوية يسقط إلى الزبون بصمت |
diff --git a/docs/review/batch-11-database.md b/docs/review/batch-11-database.md
index 5453f66..e4faa79 100644
--- a/docs/review/batch-11-database.md
+++ b/docs/review/batch-11-database.md
@@ -134 +134,17 @@
 
+### ق-٣ — أعمدة مال وحالة بلا قيد
+
+- `ledger_entries.subtotal_iqd` و`delivery_fee_iqd` و`commission_iqd`: القيد يحفظ مقادير ونوعُه يحدّد الاتّجاه (الإرجاع ينسخ مبالغ الإتمام ويطرحها)؛ مبلغ سالب يُطرح مرّتين، والجدول للإضافة فقط فلا يُصلَح. عموداه الآخران (الخصمان) يرفضان السالب، وهذه الثلاثة لا.
+- `market_payments.fee_iqd`: رسم التقسيط يُضاف إلى السعر.
+- `store_orders.payment_status`: نصّ حرّ، والكود يكتب ست قيم (`unpaid`، `awaiting_transfer`، `awaiting_payment`، `instalments`، `paid`، `refunded`) وتسمّيها لوحة التاجر نفسها. أوّل مسودّة للقيد عدّت أربعاً فقط فرفضها اختبار التوصيل — بحثي فاتته قيمتان تُكتبان من جدول، والاختبارات أمسكتها. اختباران قديمان كانا يكتبان `pending` (لا يكتبها التطبيق) — صارا `unpaid`، القيمة الافتراضيّة الحقيقيّة، ولا يتغيّر ما يختبرانه (المبلغ المحصّل عند التسليم لا يصفر إلّا لـ`paid` و`refunded`).
+- جُرِّب قبل الإصلاح: الحالات الأربع (ثلاثة مبالغ سالبة وحالة دفع مجهولة) قُبلت.
+- الإصلاح: الهجرة `20261129090000_money_and_state_checks` — `NOT VALID`، فتربط كلّ كتابة جديدة ولا تُعيد قراءة الصفوف القديمة، فلا تعطّل النشر.
+- الاختبار: `db-checks.integration.mjs` (`pnpm db:checks`) — يبني تاجراً ومتجراً وطلباً داخل معاملة تُلغى، ويكتب كلّ قيمة ممنوعة؛ فشل بالأربع قبل الهجرة ونجح بعدها، ويسأل الكتالوج والبيانات.
+- **نتيجة أُسقطت بعد التحقّق:** ظننتُ بريد موظّفي المنصّة بلا قيد الأحرف الصغيرة. التجربة أظهرت أنّ مُشغِّلاً (`codiq_guard_owner_merchant_staff_email`) يصغّره قبل الكتابة، كما في بقيّة الحسابات — فلا خلل، ولم يُضَف قيد.
+
+### ما فُحص ولم يُصلَح
+
+- **أعمدة المال `integer`** (٤٦ عموداً): أقصاها ٢٬١٤٧٬٤٨٣٬٦٤٧ د.ع. تسويةُ متجر واحد لفترة واحدة تتجاوزها فقط بمبيعات تفوق ~١٫٦ مليون دولار في الفترة. توسيعها إلى `bigint` يغيّر نوع البيانات في Prisma والكود كلّه (`BigInt` لا يُرسَل JSON) — حدّ مكتوب، لا إصلاح في هذه المراجعة.
+- **الحذف المتتالي إلى جداول المال والتدقيق** (`loyalty_entries`، `store_audit_events`، `market_payment_events`): آباؤها (المتاجر، الزبائن، الطلبات، الدفعات) لا يحذفها التطبيق حذفاً حقيقيّاً أبداً — بُحث في الكود كلّه — فالمتتالي لا يعمل.
+- **الأعمدة الزمنيّة**: ٣٠٠ عمود كلّها `timestamptz`؛ لا عمود بلا منطقة زمنيّة.
+- **الإحداثيّات** `double precision`: مقبول للخرائط.
diff --git a/package.json b/package.json
index adc0af0..1b4b2ef 100644
--- a/package.json
+++ b/package.json
@@ -101,2 +101,3 @@
     "fk:store": "tsx phase1-backend/tests/fk-store.integration.mjs",
+    "db:checks": "tsx phase1-backend/tests/db-checks.integration.mjs",
     "ps1:test": "tsx phase1-backend/tests/ps1.platform-staff.integration.mjs",
diff --git a/phase1-backend/tests/contract.list-envelope.integration.mjs b/phase1-backend/tests/contract.list-envelope.integration.mjs
index bf8dc5d..d71b3d9 100644
--- a/phase1-backend/tests/contract.list-envelope.integration.mjs
+++ b/phase1-backend/tests/contract.list-envelope.integration.mjs
@@ -287,3 +287,3 @@ try {
         totalIqd: 7500,
-        paymentStatus: "pending",
+        paymentStatus: "unpaid",
         source: "storefront",
@@ -557,3 +557,3 @@ try {
          VALUES (gen_random_uuid(), $1::uuid, $2, 'new', $3, $4, 'Baghdad', 'شارع التزامن',
-           5000, 2500, 7500, 'pending', 'storefront', $5::timestamptz)`,
+           5000, 2500, 7500, 'unpaid', 'storefront', $5::timestamptz)`,
         [
diff --git a/phase1-backend/tests/db-checks.integration.mjs b/phase1-backend/tests/db-checks.integration.mjs
new file mode 100644
index 0000000..3d9dce2
--- /dev/null
+++ b/phase1-backend/tests/db-checks.integration.mjs
@@ -0,0 +1,105 @@
+/**
+ * Review batch 11 — the money and state columns refuse what the code never writes.
+ *
+ * A ledger line holds magnitudes (its type says which way the money goes, and the table is
+ * append-only, so a wrong line stays); an instalment fee is added to a price; an order's
+ * payment status is one of six words. Each had no CHECK. This test writes the forbidden value inside a
+ * transaction that is rolled back, and expects the database to refuse it — then asks the data
+ * that no existing row breaks a check (they are NOT VALID, so old rows are never re-read).
+ */
+import assert from "node:assert/strict";
+import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";
+
+assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
+const { prisma } = await import("../src/db/prisma.ts");
+
+const ROLLBACK = new Error("rollback");
+// Rows of its own, so the test never depends on what other suites left: a merchant with a store
+// and an order — written and rolled back with each probe.
+const tag = `dbchecks${Date.now()}`;
+const [merchant, store, order] = ["a1", "b1", "c1"].map(
+  (end) => `00000000-0000-4000-8000-0000000001${end}`
+);
+const SETUP = [
+  `INSERT INTO merchants (id, email, password_hash, business_name)
+     VALUES ('${merchant}', '${tag}@example.test', 'x', 'probe')`,
+  `INSERT INTO stores (id, merchant_id, name, slug, default_subdomain)
+     VALUES ('${store}', '${merchant}', 'a', '${tag}', '${tag}')`,
+  `INSERT INTO store_orders (id, store_id, order_number, status, customer_name, total_iqd)
+     VALUES ('${order}', '${store}', '${tag}', 'new', 'probe', 0)`,
+];
+
+/** Runs `sql` after SETUP in a rolled-back transaction: the database's refusal, or null. */
+async function refusal(sql) {
+  try {
+    await prisma.$transaction(async (tx) => {
+      for (const step of SETUP) await tx.$executeRawUnsafe(step);
+      assert.equal(await tx.$executeRawUnsafe(sql), 1, `a row to write: ${sql}`);
+      throw ROLLBACK;
+    });
+  } catch (error) {
+    if (error === ROLLBACK) return null;
+    return String(error.message);
+  }
+  return null;
+}
+
+const ledgerLine = (amounts) => `INSERT INTO ledger_entries (store_id, order_id, entry_type,
+    subtotal_iqd, delivery_fee_iqd, commission_iqd, commission_bps, plan_code)
+  VALUES ('${store}', '${order}', 'order_completed', ${amounts}, 0, 'probe')`;
+
+const cases = [
+  ["a ledger line with a negative subtotal", ledgerLine("-1000, 0, 0"), "ledger_entries_amounts"],
+  ["a ledger line with a negative delivery fee", ledgerLine("0, -1, 0"), "ledger_entries_amounts"],
+  [
+    "a ledger line with a negative commission",
+    ledgerLine("1000, 0, -50"),
+    "ledger_entries_amounts",
+  ],
+  [
+    "an order whose payment status is a word the code never writes",
+    `UPDATE store_orders SET payment_status = 'pending' WHERE id = '${order}'`,
+    "store_orders_payment_status_known",
+  ],
+];
+// An instalment payment needs a whole checkout to exist; where one does, it is tried too — the
+// catalog check below holds the constraint either way.
+const [{ payments }] = await prisma.$queryRaw`
+  SELECT count(*)::int AS payments FROM market_payments`;
+if (payments > 0)
+  cases.push([
+    "an instalment plan with a negative fee",
+    `UPDATE market_payments SET fee_iqd = -1 WHERE id = (SELECT id FROM market_payments LIMIT 1)`,
+    "market_payments_fee_nonnegative",
+  ]);
+
+const taken = [];
+for (const [what, sql, constraint] of cases) {
+  const refused = await refusal(sql);
+  if (!refused?.includes(constraint)) taken.push(`${what} — ${refused ?? "accepted"}`);
+}
+assert.deepEqual(taken, [], `Written although the code never writes it:\n  ${taken.join("\n  ")}`);
+
+// The catalog: the three checks exist, whatever rows this database happens to hold.
+const CHECKS = [
+  "ledger_entries_amounts_nonnegative",
+  "market_payments_fee_nonnegative",
+  "store_orders_payment_status_known",
+];
+const present = await prisma.$queryRaw`
+  SELECT conname::text AS name FROM pg_constraint WHERE contype = 'c' AND conname = ANY(${CHECKS})`;
+assert.deepEqual(present.map((row) => row.name).sort(), [...CHECKS].sort(), "the checks exist");
+
+// The data: no existing row breaks one (the checks are NOT VALID).
+const [broken] = await prisma.$queryRaw`
+  SELECT
+    (SELECT count(*) FROM ledger_entries
+      WHERE subtotal_iqd < 0 OR delivery_fee_iqd < 0 OR commission_iqd < 0)::int AS ledger,
+    (SELECT count(*) FROM market_payments WHERE fee_iqd < 0)::int AS fees,
+    (SELECT count(*) FROM store_orders
+      WHERE payment_status NOT IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments',
+                                 'paid', 'refunded'))::int AS orders`;
+assert.deepEqual(broken, { ledger: 0, fees: 0, orders: 0 }, "no row breaks a check");
+
+console.log(JSON.stringify({ suite: "db-checks", status: "passed", tried: cases.length }));
+await prisma.$disconnect();
diff --git a/phase1-backend/tests/delivery-cod.integration.mjs b/phase1-backend/tests/delivery-cod.integration.mjs
index b329838..5a2f4df 100644
--- a/phase1-backend/tests/delivery-cod.integration.mjs
+++ b/phase1-backend/tests/delivery-cod.integration.mjs
@@ -135,3 +135,3 @@ try {
         totalIqd: 45000,
-        paymentStatus: "pending",
+        paymentStatus: "unpaid",
         source: "storefront",
diff --git a/prisma/migrations/20261129090000_money_and_state_checks/migration.sql b/prisma/migrations/20261129090000_money_and_state_checks/migration.sql
new file mode 100644
index 0000000..4167326
--- /dev/null
+++ b/prisma/migrations/20261129090000_money_and_state_checks/migration.sql
@@ -0,0 +1,28 @@
+-- Review batch 11: the money and state columns that had no CHECK.
+--
+--   - ledger_entries.subtotal_iqd / delivery_fee_iqd / commission_iqd: a ledger line holds
+--     MAGNITUDES — its `entry_type` says which way the money moves (a return copies the
+--     completion's amounts and subtracts them). A negative amount would be subtracted twice, and
+--     the line can never be corrected: the table is append-only. Its two discount columns
+--     already refuse a negative; these three did not.
+--   - market_payments.fee_iqd: the lender's fee on an instalment plan, added to the price.
+--   - store_orders.payment_status: free text; the code writes six values (checkout's
+--     `initialPaymentStatus`, the card and refund paths) and the dashboard labels the same six.
+--
+-- NOT VALID: the checks bind every new write; an old row is not re-read, so a production row
+-- that broke one cannot block the deploy (a ledger line could not be fixed anyway). The test
+-- asks the data that no row breaks one.
+--
+-- Guarded by phase1-backend/tests/db-checks.integration.mjs.
+
+ALTER TABLE ledger_entries
+  ADD CONSTRAINT ledger_entries_amounts_nonnegative
+  CHECK (subtotal_iqd >= 0 AND delivery_fee_iqd >= 0 AND commission_iqd >= 0) NOT VALID;
+
+ALTER TABLE market_payments
+  ADD CONSTRAINT market_payments_fee_nonnegative CHECK (fee_iqd >= 0) NOT VALID;
+
+ALTER TABLE store_orders
+  ADD CONSTRAINT store_orders_payment_status_known
+  CHECK (payment_status IN ('unpaid', 'awaiting_transfer', 'awaiting_payment', 'instalments', 'paid',
+                            'refunded')) NOT VALID;
```

</details>

## e091991 — test(ledger): commission rounding, the return window and a single reversal, by hand-written values

التاريخ: 2026-11-29

> Review batch 12 broke critical lines on purpose; eight of eleven left every
> suite green. Three were the ledger's own rules: the commission rounded down
> (every test used a whole-dinar commission, and two recomputed it with the
> same Math.round they were checking), the return window doubled (its one test
> goes through the returns service, which checks the window first), and a
> second automatic reversal of one order.
> ledger-rules.unit.mjs (pnpm ledger:rules, in CI) writes the values out —
> 12,350 at 5% is 618, not 617; day 15 reverses, day 15.1 does not; an order
> already reversed is not reversed again — with a stand-in transaction.
> commissionFor is exported for it. All four breaks (round down, round up,
> window, second reversal) now fail it.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 147–149 |
| `docs/review/batch-12-tests.md` | عُدّل | 27 | 0 | — ← 219–245 |
| `package.json` | عُدّل | 1 | 0 | — ← 28 |
| `phase1-backend/src/services/finance/ledger.ts` | عُدّل | 1 | 1 | 18 ← 18 |
| `phase1-backend/tests/ledger-rules.unit.mjs` | أُضيف | 91 | 0 | — ← 1–91 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index 0110c42..881df2b 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -146,2 +146,5 @@ jobs:
 
+      - name: "Unit — the ledger's commission rounding, return window and single reversal (review batch 12)"
+        run: pnpm ledger:rules
+
       - name: "Unit — a market shopper reads Arabic errors, whatever the server wrote (review batch 2, م-١)"
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
index 26a8a2a..6bd13b3 100644
--- a/docs/review/batch-12-tests.md
+++ b/docs/review/batch-12-tests.md
@@ -218 +218,28 @@
 
+### ت-١ — اختبار موجود لا يُشغَّل
+
+`pc1.platform-contact.integration.mjs` له سكربت بلا خطوة CI: الدليل الوحيد على أنّ مشرفاً يملك صلاحيات المنصّة التسع لا يغيّر رقم الدعم المنشور، وأنّ كلمة سرّ المالك تبقى حين يغيّر بريده — لا يُشغَّل على أيّ دفع. سمّته مراجعة سابقة ولم يمنع شيءٌ التكرار.
+
+- الإصلاح: خطوة CI، وحارس `ci-wiring` (`pnpm ci:wiring`) يتتبّع خطوات CI والسكربتات واستيراد الاختبارات؛ فشل يسمّي `pc1` قبل الخطوة ونجح بعدها.
+
+### ت-٢ — كسرٌ متعمَّد لأسطر حرجة: ٨ من ١١ لم يلحظها أيّ اختبار
+
+كُسر كلّ سطر وحده، وشُغّلت الاختبارات التي تذكره (ثمّ مجموعة أوسع للناجين)، وأُعيد السطر:
+
+| الكسر | النتيجة أوّلاً |
+|---|---|
+| العمولة تُقرَّب للأسفل بدل الأقرب | نجا (cd3، review-fixes، ps1، cd5، market-rewards) |
+| نافذة عكس الإرجاع ضعفان | نجا (cd3 — الإرجاع يفحص النافذة قبل الدفتر) |
+| عكس آليّ ثانٍ للطلب نفسه | نجا |
+| عكس يدويّ ثانٍ (`ALREADY_REVERSED`) | نجا |
+| قفل الطلب في العكس اليدويّ (إصلاح الدفعة ٢، م-١٠) | نجا |
+| رفض الكتابة من موقع شقيق (CSRF `same-site`) | أُمسك (ri1) |
+| المبلغ المحصَّل عند التسليم لطلب مُعاد مبلغه | نجا (delivery، md1) |
+| شرط المخزون عند إتمام طلب انقضى حجزه | نجا (inventory-cas، guest-checkout، market-cart، md1، retention، phase9a، phase20a) |
+| شرط المخزون في POS مع المحجوز | أُمسك (pos) |
+| شرط المخزون عند شطب مرتجع | نجا (ri1، inventory-movements) |
+| إلغاء الزبون يُحسب على المتجر | أُمسك (market-stores) |
+
+نمطان: اختبارات تحسب المتوقَّع بالصيغة نفسها التي تفحصها (`Math.round(...)` في الاختبار)، فلا تختلف عن الكود أبداً؛ وحالات حدّ لا يسأل عنها أحد (المرّة الثانية، اليوم السادس عشر، الطلب المُعاد مبلغه).
+
+**الإصلاح ١ — قواعد الدفتر الثلاث:** `ledger-rules.unit.mjs` (`pnpm ledger:rules`) بقيم مكتوبة باليد (١٢٣٥٠ × ٥٪ = ٦١٨ لا ٦١٧)، وحدود النافذة (١٥ يوماً تُعكس، ١٥٫١ لا)، ومرّة واحدة — بمعاملة بديلة، فالقاعدة قاعدة الدالّة لا قاعدة البيانات. الكسور الأربعة (مع التقريب للأعلى) أُمسكت.
diff --git a/package.json b/package.json
index 1b4b2ef..e952f94 100644
--- a/package.json
+++ b/package.json
@@ -27,2 +27,3 @@
     "order:export": "tsx phase1-backend/tests/order-export.unit.mjs",
+    "ledger:rules": "tsx phase1-backend/tests/ledger-rules.unit.mjs",
     "price:label": "tsx phase1-backend/tests/price-label.unit.mjs",
diff --git a/phase1-backend/src/services/finance/ledger.ts b/phase1-backend/src/services/finance/ledger.ts
index cdb2bcf..8bc701c 100644
--- a/phase1-backend/src/services/finance/ledger.ts
+++ b/phase1-backend/src/services/finance/ledger.ts
@@ -17,3 +17,3 @@ export const RETURN_REVERSAL_WINDOW_DAYS = 15;
 
-function commissionFor(subtotalIqd: number, commissionBps: number): number {
+export function commissionFor(subtotalIqd: number, commissionBps: number): number {
   return Math.round((subtotalIqd * commissionBps) / 10000);
diff --git a/phase1-backend/tests/ledger-rules.unit.mjs b/phase1-backend/tests/ledger-rules.unit.mjs
new file mode 100644
index 0000000..d45ceb6
--- /dev/null
+++ b/phase1-backend/tests/ledger-rules.unit.mjs
@@ -0,0 +1,91 @@
+/**
+ * Review batch 12 — the ledger's three rules, held by values that do not repeat the code.
+ *
+ * Breaking each rule on purpose left every suite green: the commission rounded down instead of
+ * to the nearest dinar (every test used a subtotal whose commission is a whole number, and two
+ * recomputed it with the same `Math.round` they were meant to check), the return window doubled
+ * (the one test of it goes through the returns service, which checks the window first), and a
+ * second automatic reversal of one order written (nothing ever asked twice).
+ *
+ * The values here are written out by hand. `recordOrderReturn` gets a stand-in transaction: the
+ * rules are its own, whatever the database holds.
+ */
+import assert from "node:assert/strict";
+
+process.env.DATABASE_URL ??= "postgresql://unused@localhost:5432/unused"; // never connected
+const { commissionFor, recordOrderReturn, RETURN_REVERSAL_WINDOW_DAYS } = await import(
+  "../src/services/finance/ledger.ts"
+);
+
+// 1. commission: to the nearest dinar, half up
+assert.equal(commissionFor(12_350, 500), 618, "617.5 → 618, not 617");
+assert.equal(commissionFor(12_340, 500), 617, "617.0");
+assert.equal(commissionFor(12_345, 500), 617, "617.25 → 617, not 618");
+assert.equal(commissionFor(150, 333), 5, "4.995 → 5");
+assert.equal(commissionFor(100, 1), 0, "0.01 → 0");
+assert.equal(commissionFor(0, 1000), 0);
+assert.equal(commissionFor(40_000, 0), 0, "a zero-commission plan");
+
+// 2 and 3. the automatic reversal: inside the window only, and once
+const DAY = 24 * 60 * 60 * 1000;
+const completedAt = new Date(Date.now() - 365 * DAY); // any instant: the stand-in has no clock
+function ledger({ reversed = false } = {}) {
+  const written = [];
+  const tx = {
+    ledgerEntry: {
+      findFirst: async ({ where }) => {
+        if (where.entryType === "order_completed")
+          return {
+            storeId: "s",
+            orderId: "o",
+            createdAt: completedAt,
+            subtotalIqd: 20_000,
+            deliveryFeeIqd: 3_000,
+            loyaltyDiscountIqd: 0,
+            platformDiscountIqd: 0,
+            commissionIqd: 600,
+            commissionBps: 300,
+            planCode: "free",
+          };
+        return reversed ? { id: "earlier-reversal" } : null;
+      },
+      create: async ({ data }) => written.push(data),
+    },
+  };
+  return { tx, written };
+}
+const after = (days) => new Date(completedAt.valueOf() + days * DAY);
+assert.equal(RETURN_REVERSAL_WINDOW_DAYS, 15, "ADR-006: fifteen days");
+
+for (const [days, expected] of [
+  [1, "reversed"],
+  [14.9, "reversed"],
+  [15, "reversed"],
+  [15.1, "outside_window"],
+  [16, "outside_window"],
+  [30, "outside_window"],
+]) {
+  const { tx, written } = ledger();
+  const outcome = await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(days) });
+  assert.equal(outcome, expected, `a return ${days} days after completion`);
+  assert.equal(written.length, expected === "reversed" ? 1 : 0, `${days} days: lines written`);
+}
+
+{
+  const { tx, written } = ledger({ reversed: true });
+  const outcome = await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(1) });
+  assert.equal(outcome, "reversed", "an order already reversed reports so");
+  assert.deepEqual(written, [], "…and is not reversed a second time");
+}
+
+{
+  const { tx, written } = ledger();
+  await recordOrderReturn(tx, { storeId: "s", orderId: "o", now: after(2) });
+  assert.deepEqual(
+    [written[0].entryType, written[0].subtotalIqd, written[0].commissionIqd],
+    ["order_returned", 20_000, 600],
+    "the reversal copies the completion's magnitudes; its type says which way"
+  );
+}
+
+console.log(JSON.stringify({ suite: "ledger-rules", status: "passed" }));
```

</details>

## ce934b8 — fix(ledger): an order is reversed at most once — tested, and refused by the database

التاريخ: 2026-11-29

> Review batch 12 removed, on purpose, the manual reversal's ALREADY_REVERSED
> refusal and the order lock review batch 2 added against a double click: both
> left every suite green, since no test ever asked twice. ps1 now asks again
> (409) and sends two clicks at once on five returned orders (one reversal,
> one refusal each); both breaks fail it.
> Without the lock the race really wrote two reversals of one order into the
> test database (the money subtracted twice) and nothing refused the second.
> A partial unique index, one reversal per order (returned is a final state),
> now does; db-checks writes a second reversal: accepted before the migration,
> refused after.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/PROJECT_STATE.md` | عُدّل | 1 | 1 | 39 ← 39 |
| `docs/review/batch-12-tests.md` | عُدّل | 2 | 0 | — ← 246–247 |
| `phase1-backend/tests/db-checks.integration.mjs` | عُدّل | 14 | 1 | 37 ← 37، — ← 65–73، — ← 101–104 |
| `phase1-backend/tests/ps1.platform-staff.integration.mjs` | عُدّل | 57 | 0 | — ← 1453–1509 |
| `prisma/migrations/20261129100000_one_reversal_per_order/migration.sql` | أُضيف | 12 | 0 | — ← 1–12 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/PROJECT_STATE.md b/docs/PROJECT_STATE.md
index 048829e..926e6df 100644
--- a/docs/PROJECT_STATE.md
+++ b/docs/PROJECT_STATE.md
@@ -38,3 +38,3 @@
 |---|---|
-| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٨ هجرة** في المستودع حتى `20261129090000_money_and_state_checks` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
+| قاعدة البيانات | PostgreSQL 18 على Neon مع Prisma · **١٠٩ هجرة** في المستودع حتى `20261129100000_one_reversal_per_order` — والمطبَّق في الإنتاج **يُقرأ من سجلّ النشر وحده** (مقيسة من `_prisma_migrations`، لا مفترضة) |
 | الهويات | **خمس هويات جلسات منفصلة**: `platform_owner` · `platform_staff` · `merchant` · `staff` · `customer` — وكل تبديل هوية يسقط إلى الزبون بصمت |
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
index 6bd13b3..0a09b01 100644
--- a/docs/review/batch-12-tests.md
+++ b/docs/review/batch-12-tests.md
@@ -245 +245,3 @@
 **الإصلاح ١ — قواعد الدفتر الثلاث:** `ledger-rules.unit.mjs` (`pnpm ledger:rules`) بقيم مكتوبة باليد (١٢٣٥٠ × ٥٪ = ٦١٨ لا ٦١٧)، وحدود النافذة (١٥ يوماً تُعكس، ١٥٫١ لا)، ومرّة واحدة — بمعاملة بديلة، فالقاعدة قاعدة الدالّة لا قاعدة البيانات. الكسور الأربعة (مع التقريب للأعلى) أُمسكت.
+
+**الإصلاح ٢ — العكس اليدويّ مرّة واحدة:** `ps1` يطلب العكس ثانيةً (٤٠٩ `ALREADY_REVERSED`)، ثمّ نقرتين معاً على خمسة طلبات مرتجعة (عكسٌ واحد ورفضٌ واحد في كلّ مرّة). أُمسك الكسران (حذف الرفض، وحذف القفل). وحين حُذف القفل كتب السباق فعلاً عكسَين للطلب نفسه في قاعدة الاختبار — المال يُطرح مرّتين — ولم ترفض القاعدة الثاني. فأُضيفت الهجرة `20261129100000_one_reversal_per_order`: فهرس فريد جزئيّ، عكسٌ واحد لكلّ طلب (`returned` حالة نهائيّة، فلا عكس ثانٍ مشروع). `db-checks` يكتب عكساً ثانياً: قُبل قبل الهجرة ورُفض بعدها.
diff --git a/phase1-backend/tests/db-checks.integration.mjs b/phase1-backend/tests/db-checks.integration.mjs
index 3d9dce2..7e7badb 100644
--- a/phase1-backend/tests/db-checks.integration.mjs
+++ b/phase1-backend/tests/db-checks.integration.mjs
@@ -36,3 +36,3 @@ async function refusal(sql) {
       for (const step of SETUP) await tx.$executeRawUnsafe(step);
-      assert.equal(await tx.$executeRawUnsafe(sql), 1, `a row to write: ${sql}`);
+      assert.ok((await tx.$executeRawUnsafe(sql)) >= 1, `a row to write: ${sql}`);
       throw ROLLBACK;
@@ -64,2 +64,11 @@ const cases = [
 ];
+// Review batch 12: a second reversal of one order (it would subtract the money twice).
+cases.push([
+  "a second reversal of one order",
+  `INSERT INTO ledger_entries (store_id, order_id, entry_type, subtotal_iqd, delivery_fee_iqd,
+       commission_iqd, commission_bps, plan_code)
+     SELECT '${store}', '${order}', kind, 1000, 0, 50, 500, 'probe'
+       FROM unnest(ARRAY['order_completed', 'order_returned', 'manual_adjustment']) kind`,
+  "23505", // a unique index names its key, not itself; the catalog check below names it
+]);
 // An instalment payment needs a whole checkout to exist; where one does, it is tried too — the
@@ -91,2 +100,6 @@ const present = await prisma.$queryRaw`
 assert.deepEqual(present.map((row) => row.name).sort(), [...CHECKS].sort(), "the checks exist");
+const [{ unique }] = await prisma.$queryRaw`
+  SELECT count(*)::int AS unique FROM pg_indexes
+   WHERE indexname = 'ledger_entries_one_reversal_per_order' AND indexdef LIKE 'CREATE UNIQUE%'`;
+assert.equal(unique, 1, "one reversal per order: the unique index exists");
 
diff --git a/phase1-backend/tests/ps1.platform-staff.integration.mjs b/phase1-backend/tests/ps1.platform-staff.integration.mjs
index d193433..8a5ca0a 100644
--- a/phase1-backend/tests/ps1.platform-staff.integration.mjs
+++ b/phase1-backend/tests/ps1.platform-staff.integration.mjs
@@ -1452,2 +1452,59 @@ try {
   bump();
+  // Review batch 12: the same order cannot be reversed twice — asked again, and asked twice at
+  // once (the second click waits on the order's lock, then sees the first reversal). Breaking
+  // either guard on purpose left every suite green.
+  const again = await request("/platform/finance/adjustments", {
+    method: "POST",
+    token: accToken,
+    body: { orderId: returnedOrder.id, note: "مرّة ثانية" },
+  });
+  assert.equal(again.status, 409, JSON.stringify(again.payload));
+  assert.equal(again.payload.error.code, "ALREADY_REVERSED");
+  for (let round = 0; round < 5; round += 1) {
+    const raced = await prisma.storeOrder.create({
+      data: {
+        storeId: store.id,
+        orderNumber: `PS1-RACE-${round}`,
+        status: "returned",
+        customerName: "زبون النقرتين",
+        totalIqd: 12000,
+        subtotalIqd: 10000,
+        deliveryFeeIqd: 2000,
+      },
+    });
+    await prisma.ledgerEntry.create({
+      data: {
+        storeId: store.id,
+        orderId: raced.id,
+        entryType: "order_completed",
+        subtotalIqd: 10000,
+        deliveryFeeIqd: 2000,
+        commissionIqd: 250,
+        commissionBps: 250,
+        planCode: "free",
+      },
+    });
+    const clicks = await Promise.all(
+      [1, 2].map(() =>
+        request("/platform/finance/adjustments", {
+          method: "POST",
+          token: accToken,
+          body: { orderId: raced.id, note: "نقرتان" },
+        })
+      )
+    );
+    assert.deepEqual(
+      clicks.map((click) => click.status).sort(),
+      [201, 409],
+      `two clicks at once: one reversal, one refusal (round ${round})`
+    );
+    assert.equal(
+      await prisma.ledgerEntry.count({
+        where: { orderId: raced.id, entryType: "manual_adjustment" },
+      }),
+      1,
+      "one reversal line"
+    );
+    bump();
+  }
   const adjustmentAudit = await prisma.platformAuditEvent.findFirst({
diff --git a/prisma/migrations/20261129100000_one_reversal_per_order/migration.sql b/prisma/migrations/20261129100000_one_reversal_per_order/migration.sql
new file mode 100644
index 0000000..ee6b05c
--- /dev/null
+++ b/prisma/migrations/20261129100000_one_reversal_per_order/migration.sql
@@ -0,0 +1,12 @@
+-- Review batch 12: an order is reversed in the ledger at most once.
+--
+-- A return subtracts the completion's amounts (`order_returned`, or the owner's
+-- `manual_adjustment` for a late one). Two reversals of one order subtract the money twice from
+-- the merchant's payout, and the table is append-only. The code checks first, under a lock on
+-- the order — but removing that lock on purpose (review batch 12) let two clicks at once write
+-- two reversals, and nothing in the database refused the second. Now it does. `returned` is a
+-- final order state, so one reversal per order is the whole of the rule.
+
+CREATE UNIQUE INDEX ledger_entries_one_reversal_per_order
+  ON ledger_entries (order_id)
+  WHERE entry_type IN ('order_returned', 'manual_adjustment');
```

</details>

## 4642dda — test(delivery): a refunded order has nothing to collect at the door

التاريخ: 2026-11-29

> Review batch 12: removing the line that zeroes a refunded order's cash left
> delivery-cod and md1 green — the courier would collect the full price from a
> shopper who was refunded. The prepaid table gains a refunded order: 0 in the
> manifest and in the reconciliation. The break now fails it.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-12-tests.md` | عُدّل | 2 | 0 | — ← 248–249 |
| `phase1-backend/tests/delivery-cod.integration.mjs` | عُدّل | 11 | 4 | — ← 451–453، 469–471 ← 472–478، 480 ← 487 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
index 0a09b01..cb1c634 100644
--- a/docs/review/batch-12-tests.md
+++ b/docs/review/batch-12-tests.md
@@ -247 +247,3 @@
 **الإصلاح ٢ — العكس اليدويّ مرّة واحدة:** `ps1` يطلب العكس ثانيةً (٤٠٩ `ALREADY_REVERSED`)، ثمّ نقرتين معاً على خمسة طلبات مرتجعة (عكسٌ واحد ورفضٌ واحد في كلّ مرّة). أُمسك الكسران (حذف الرفض، وحذف القفل). وحين حُذف القفل كتب السباق فعلاً عكسَين للطلب نفسه في قاعدة الاختبار — المال يُطرح مرّتين — ولم ترفض القاعدة الثاني. فأُضيفت الهجرة `20261129100000_one_reversal_per_order`: فهرس فريد جزئيّ، عكسٌ واحد لكلّ طلب (`returned` حالة نهائيّة، فلا عكس ثانٍ مشروع). `db-checks` يكتب عكساً ثانياً: قُبل قبل الهجرة ورُفض بعدها.
+
+**الإصلاح ٣ — طلب مُعاد مبلغه لا يُحصَّل عند الباب:** `delivery-cod` أضاف طلباً `refunded` إلى جدول الدفع المسبق: صفر في كشف المندوب وفي التسوية. أُمسك الكسر.
diff --git a/phase1-backend/tests/delivery-cod.integration.mjs b/phase1-backend/tests/delivery-cod.integration.mjs
index 5a2f4df..06057be 100644
--- a/phase1-backend/tests/delivery-cod.integration.mjs
+++ b/phase1-backend/tests/delivery-cod.integration.mjs
@@ -450,2 +450,5 @@ try {
     ["1102", "instalments"],
+    // Review batch 12: the line that zeroes a refunded order's cash could be removed with every
+    // suite green — the courier would have collected the full price from a refunded shopper.
+    ["1103", "refunded"],
   ]) {
@@ -468,5 +471,9 @@ try {
   assert.deepEqual(
-    { card: cashFor("DLV-1101"), instalments: cashFor("DLV-1102") },
-    { card: "0", instalments: "5000" },
-    "paid → nothing to collect; instalments → the delivery fee alone"
+    {
+      card: cashFor("DLV-1101"),
+      instalments: cashFor("DLV-1102"),
+      refunded: cashFor("DLV-1103"),
+    },
+    { card: "0", instalments: "5000", refunded: "0" },
+    "paid or refunded → nothing to collect; instalments → the delivery fee alone"
   );
@@ -479,3 +486,3 @@ try {
     { delivered: prepaidRow.delivered, collectedIqd: prepaidRow.collectedIqd },
-    { delivered: 2, collectedIqd: 5000 },
+    { delivered: 3, collectedIqd: 5000 },
     "the courier owes the merchant the cash he collected — 5,000, not 90,000"
```

</details>

## c0a2b3c — test(inventory): a write-off or a completion the stock no longer covers is refused in words

التاريخ: 2026-11-29

> Review batch 12: removing the stock condition on a return write-off, or on
> completing an order whose reserved units were sold or counted away, left
> every suite green (seven for the completion). The stock_quantity >= 0 CHECK
> still stopped the negative, as a 500 with no message.
> ri1 gains both: 422 INSUFFICIENT_AVAILABLE_STOCK, the stock and the
> reservation untouched, and the same order settles once the stock is back.
> Both breaks now fail it — with these, all eight surviving breaks do.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-12-tests.md` | عُدّل | 4 | 0 | — ← 250–253 |
| `phase1-backend/tests/ri1.return-inspection.integration.mjs` | عُدّل | 68 | 0 | — ← 299–366 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
index cb1c634..f85c39f 100644
--- a/docs/review/batch-12-tests.md
+++ b/docs/review/batch-12-tests.md
@@ -249 +249,5 @@
 **الإصلاح ٣ — طلب مُعاد مبلغه لا يُحصَّل عند الباب:** `delivery-cod` أضاف طلباً `refunded` إلى جدول الدفع المسبق: صفر في كشف المندوب وفي التسوية. أُمسك الكسر.
+
+**الإصلاح ٤ — المخزون لا يكفي، فيُقال للتاجر بكلماته:** `ri1` أضاف حالتين: شطب مرتجع أكبر من المخزون المتبقّي، وإتمام طلب لم يعد المخزون يغطّي حجزه. كلاهما ٤٢٢ `INSUFFICIENT_AVAILABLE_STOCK` ولا يتحرّك شيء، ثمّ يُسوّى الطلب حين يعود المخزون. قبلها كان حذف شرط المخزون لا يلحظه أحد — قيد القاعدة `stock_quantity >= 0` يمنع السالب، لكن كخطأ ٥٠٠ بلا رسالة. الكسران أُمسكا.
+
+**الحصيلة:** الكسور الثمانية الناجية كلّها صارت تُسقط اختباراً.
diff --git a/phase1-backend/tests/ri1.return-inspection.integration.mjs b/phase1-backend/tests/ri1.return-inspection.integration.mjs
index 3d724a6..bee5def 100644
--- a/phase1-backend/tests/ri1.return-inspection.integration.mjs
+++ b/phase1-backend/tests/ri1.return-inspection.integration.mjs
@@ -298,2 +298,70 @@ try {
 
+  // ---------- 1b. a write-off larger than the stock left is refused in words ----------
+  // Review batch 12: removing the stock condition on the write-off left ri1 green — the
+  // database's CHECK still stopped a negative, as a 500 instead of this message.
+  {
+    const orderId = await placeOrder(2);
+    await advance(orderId, ["processing", "preparation", "out_for_delivery", "returned"]);
+    const row = (await request(inspectA, { token: tokenA })).payload.returns.find(
+      (entry) => entry.orderId === orderId
+    );
+    const stockBefore = await variantStock();
+    await prisma.productVariant.update({ where: { id: variantId }, data: { stockQuantity: 1 } });
+    const refused = await request(`${inspectA}/${row.id}/resolve`, {
+      method: "POST",
+      token: tokenA,
+      body: { restockQty: 0, writeOffQty: 2 },
+    });
+    assert.equal(refused.status, 422, JSON.stringify(refused.payload));
+    assert.equal(refused.payload.error.code, "INSUFFICIENT_AVAILABLE_STOCK");
+    assert.equal(await variantStock(), 1, "nothing was written off");
+    assert.equal((await reservationFor(orderId)).returnDisposition, "pending_inspection");
+    await prisma.productVariant.update({
+      where: { id: variantId },
+      data: { stockQuantity: stockBefore },
+    });
+    const resolved = await request(`${inspectA}/${row.id}/resolve`, {
+      method: "POST",
+      token: tokenA,
+      body: { restockQty: 2, writeOffQty: 0 },
+    });
+    assert.equal(resolved.status, 200, "…and the same return resolves once the stock is there");
+    summary.writeOffBeyondStockRefused = true;
+  }
+
+  // ---------- 1c. completing an order the stock no longer covers is refused in words ----------
+  // Review batch 12: removing the stock condition on completion left seven suites green (the
+  // database's CHECK stopped the negative, as a 500). The units were sold or counted away
+  // while the order travelled: the merchant is told, and nothing moves.
+  {
+    const orderId = await placeOrder(2);
+    await advance(orderId, ["processing", "preparation", "out_for_delivery"]);
+    const stockBefore = await variantStock();
+    await prisma.productVariant.update({ where: { id: variantId }, data: { stockQuantity: 1 } });
+    const current = await request(`${ordersA}/${orderId}`, { token: tokenA });
+    const completed = await request(`${ordersA}/${orderId}/status`, {
+      method: "POST",
+      token: tokenA,
+      body: { toStatus: "completed", expectedVersion: current.payload.order.version },
+    });
+    assert.equal(completed.status, 422, JSON.stringify(completed.payload));
+    assert.equal(completed.payload.error.code, "INSUFFICIENT_AVAILABLE_STOCK");
+    assert.equal(await variantStock(), 1, "no unit left the shelf");
+    assert.equal((await reservationFor(orderId)).status, "active", "the reservation stands");
+    await prisma.productVariant.update({
+      where: { id: variantId },
+      data: { stockQuantity: stockBefore },
+    });
+    await advance(orderId, ["returned"]);
+    const row = (await request(inspectA, { token: tokenA })).payload.returns.find(
+      (entry) => entry.orderId === orderId
+    );
+    await request(`${inspectA}/${row.id}/resolve`, {
+      method: "POST",
+      token: tokenA,
+      body: { restockQty: 2, writeOffQty: 0 },
+    });
+    summary.completionBeyondStockRefused = true;
+  }
+
   // ---------- 2. ACTIVE-WRITE-OFF + the low-stock alert ----------
```

</details>

## 1b45999 — docs(review): batch 12 log — a row for every test file, saying how it was checked

التاريخ: 2026-11-29

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-12-tests.md` | عُدّل | 203 | 203 | 13–215 ← 13–215 |

هذا الكومِت غيّر ٤٠٦ سطراً — كلّ سطر منها: `git show 1b45999`.

## 9913255 — test: four suites leave the platform's shared settings as they found them

التاريخ: 2026-11-29

> Review batch 12 fingerprinted the platform-wide tables after every one of the
> 214 local CI steps. Four suites changed one and walked away: phase 16 left
> the growth plan at 30,000 and six stores for every suite after it, M7a left
> the market's help contacts, PC-1 the platform's contact details, and P27
> emptied the platform settings. Even the local test database carried the
> edited growth plan from earlier runs.
> helpers/shared-state.ts fingerprints those tables (ids and timestamps aside);
> each of the four takes it before its first write, restores what it changed
> in its finally, and asserts the fingerprint again. On a database fresh from
> the migrations all four pass and change nothing shared (plan_versions, a
> price history, grows by design); disabling each restore on purpose fails it.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `docs/review/batch-12-tests.md` | عُدّل | 18 | 0 | — ← 254–271 |
| `phase1-backend/tests/helpers/shared-state.ts` | أُضيف | 53 | 0 | — ← 1–53 |
| `phase1-backend/tests/market-help.integration.mjs` | عُدّل | 10 | 0 | — ← 82–85، — ← 623–627، — ← 629 |
| `phase1-backend/tests/p27-brand.integration.mjs` | عُدّل | 16 | 0 | — ← 952–957، — ← 964–973 |
| `phase1-backend/tests/pc1.platform-contact.integration.mjs` | عُدّل | 15 | 0 | — ← 95–99، — ← 707–716 |
| `phase1-backend/tests/phase16.plans-entitlements.integration.ts` | عُدّل | 22 | 0 | — ← 18، — ← 59–62، — ← 625–641 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/docs/review/batch-12-tests.md b/docs/review/batch-12-tests.md
index 740f374..45d8dd2 100644
--- a/docs/review/batch-12-tests.md
+++ b/docs/review/batch-12-tests.md
@@ -253 +253,19 @@
 **الحصيلة:** الكسور الثمانية الناجية كلّها صارت تُسقط اختباراً.
+
+### ت-٣ — أربعة اختبارات تترك إعدادات المنصّة المشتركة متغيّرة
+
+أُخذت بصمة (md5) لجداول المنصّة المشتركة بعد كلّ خطوة من خطوات CI الـ٢١٤. الخطوة التي تغيّر جدولاً ولا تعيده قُرئت:
+
+| الاختبار | ما تركه |
+|---|---|
+| phase 16 (الخطط) | خطّة `growth` بسعر ٣٠٬٠٠٠ وحدّ ٦ متاجر — لكلّ اختبار بعده |
+| M7a (`market:help`) | جهات تواصل المساعدة في إعدادات السوق |
+| PC-1 (`pc1`) | بيانات تواصل المنصّة |
+| P27 (`brand:test`) | يفرّغ إعدادات المنصّة كلّها ويتركها فارغة (أو بشعاره) |
+
+ليست تسريباً: M3 يعيد الأقسام نفسها بمعرّفات جديدة؛ الإقلاع الأوّل (151–152) يعمل على قاعدة أخرى؛ `plan_versions` سجلّ أسعار يكبر عمداً.
+
+حتّى قاعدة الاختبار المحلّيّة قبل التشغيل كانت تحمل `growth` بالسعر المعدَّل من تشغيلات سابقة.
+
+- الإصلاح: `tests/helpers/shared-state.ts` — بصمة الجداول المشتركة (بلا المعرّفات والأوقات). كلّ اختبار من الأربعة يأخذها قبل أوّل كتابة، ويعيد ما غيّره في `finally`، ثمّ يتحقّق أنّها كما وجدها.
+- التحقّق: على قاعدة جديدة من الهجرات، الأربعة تنجح ولا تغيّر جدولاً مشتركاً (عدا `plan_versions`). وتعطيل الاستعادة عمداً في كلّ واحد منها يُسقطه — أُمسكت الأربعة.
diff --git a/phase1-backend/tests/helpers/shared-state.ts b/phase1-backend/tests/helpers/shared-state.ts
new file mode 100644
index 0000000..f291fbd
--- /dev/null
+++ b/phase1-backend/tests/helpers/shared-state.ts
@@ -0,0 +1,53 @@
+/**
+ * Review batch 12 — a suite leaves the platform's shared settings as it found them.
+ *
+ * The suites share one database, in order. Most tables are a store's, and each suite makes its
+ * own stores. A handful are the PLATFORM's — its plans and their limits, its settings and
+ * published contacts, the market's settings — and a suite that changes one and walks away
+ * changes every suite after it. Batch 12 fingerprinted these tables after every CI step and
+ * found three that did: phase 16 left the `growth` plan at a new price and store limit, M7a
+ * left the market's help contacts, and PC-1 left the platform's contact details.
+ *
+ * `sharedState()` is the fingerprint (one md5 per table, ignoring ids and timestamps, so a row
+ * deleted and recreated with the same content is the same); a suite takes it before its first
+ * write and asserts it again at the end of its `finally`, after restoring what it changed.
+ */
+import assert from "node:assert/strict";
+import type { PrismaClient } from "@prisma/client";
+
+export const SHARED_TABLES = [
+  "plans",
+  "plan_features",
+  "platform_settings",
+  "market_settings",
+  "feature_flags",
+  "capabilities",
+  "notification_event_kinds",
+  "reserved_store_slugs",
+  "services",
+  "service_dependencies",
+  "market_categories",
+] as const;
+
+export async function sharedState(prisma: PrismaClient): Promise<Record<string, string>> {
+  const rows = await prisma.$queryRawUnsafe<{ name: string; digest: string }[]>(
+    SHARED_TABLES.map(
+      (table) =>
+        `SELECT '${table}' AS name, md5(coalesce(string_agg(r, '|' ORDER BY r), '')) AS digest
+           FROM (SELECT (to_jsonb(x) - 'id' - 'created_at' - 'updated_at')::text AS r
+                   FROM ${table} x) rows`
+    ).join(" UNION ALL ")
+  );
+  return Object.fromEntries(rows.map((row) => [row.name, row.digest]));
+}
+
+/** Asserts the shared tables are as `before` found them, naming the ones that are not. */
+export async function assertSharedStateRestored(
+  prisma: PrismaClient,
+  before: Record<string, string>,
+  suite: string
+) {
+  const after = await sharedState(prisma);
+  const changed = SHARED_TABLES.filter((table) => after[table] !== before[table]);
+  assert.deepEqual(changed, [], `${suite} left the platform's shared tables changed: ${changed}`);
+}
diff --git a/phase1-backend/tests/market-help.integration.mjs b/phase1-backend/tests/market-help.integration.mjs
index eaac5d5..cc675dd 100644
--- a/phase1-backend/tests/market-help.integration.mjs
+++ b/phase1-backend/tests/market-help.integration.mjs
@@ -81,2 +81,6 @@ async function signIn(phone) {
 const created = { stores: [], sections: [] };
+// Review batch 12: the help contacts this suite writes are the market's own; they used to stay.
+const { sharedState, assertSharedStateRestored } = await import("./helpers/shared-state.ts");
+const sharedBefore = await sharedState(prisma);
+const marketSettingsBefore = await prisma.marketSetting.findMany();
 try {
@@ -618,3 +622,9 @@ try {
     .catch(() => undefined);
+  await prisma.marketSetting.deleteMany({
+    where: { key: { notIn: marketSettingsBefore.map((row) => row.key) } },
+  });
+  for (const { key, value } of marketSettingsBefore)
+    await prisma.marketSetting.update({ where: { key }, data: { value } });
   server.close();
+  await assertSharedStateRestored(prisma, sharedBefore, "market-help");
   await prisma.$disconnect();
diff --git a/phase1-backend/tests/p27-brand.integration.mjs b/phase1-backend/tests/p27-brand.integration.mjs
index 8338044..25e11a7 100644
--- a/phase1-backend/tests/p27-brand.integration.mjs
+++ b/phase1-backend/tests/p27-brand.integration.mjs
@@ -951,2 +951,8 @@ async function main() {
 
+// Review batch 12: this suite empties the platform's settings to start from a known state, and
+// used to leave them empty (or holding its logo) for every suite after it.
+const { sharedState, assertSharedStateRestored } = await import("./helpers/shared-state.ts");
+const sharedBefore = await sharedState(prisma);
+const settingsBefore = await prisma.platformSetting.findMany();
+
 main()
@@ -957,2 +963,12 @@ main()
   .finally(async () => {
+    try {
+      await prisma.platformSetting.deleteMany({});
+      await prisma.platformSetting.createMany({
+        data: settingsBefore.map(({ key, value }) => ({ key, value })),
+      });
+      await assertSharedStateRestored(prisma, sharedBefore, "P27 brand");
+    } catch (error) {
+      console.error(error);
+      process.exitCode = 1;
+    }
     await prisma.$disconnect();
diff --git a/phase1-backend/tests/pc1.platform-contact.integration.mjs b/phase1-backend/tests/pc1.platform-contact.integration.mjs
index 3f5cb94..d271580 100644
--- a/phase1-backend/tests/pc1.platform-contact.integration.mjs
+++ b/phase1-backend/tests/pc1.platform-contact.integration.mjs
@@ -94,2 +94,7 @@ const contactRow = (key) => sql.query("SELECT value FROM platform_settings WHERE
 const summary = {};
+// Review batch 12: the contact details this suite writes are the platform's own. It used to
+// leave them for every suite after it.
+const { sharedState, assertSharedStateRestored } = await import("./helpers/shared-state.ts");
+const sharedBefore = await sharedState(prisma);
+const settingsBefore = await prisma.platformSetting.findMany();
 
@@ -701,2 +706,12 @@ try {
 } finally {
+  await prisma.platformSetting.deleteMany({
+    where: { key: { notIn: settingsBefore.map((row) => row.key) } },
+  });
+  for (const { key, value } of settingsBefore)
+    await prisma.platformSetting.upsert({
+      where: { key },
+      update: { value },
+      create: { key, value },
+    });
+  await assertSharedStateRestored(prisma, sharedBefore, "pc1");
   await sql.end().catch(() => {});
diff --git a/phase1-backend/tests/phase16.plans-entitlements.integration.ts b/phase1-backend/tests/phase16.plans-entitlements.integration.ts
index 944f9bc..46c4325 100644
--- a/phase1-backend/tests/phase16.plans-entitlements.integration.ts
+++ b/phase1-backend/tests/phase16.plans-entitlements.integration.ts
@@ -17,2 +17,3 @@ import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.js";
 import { activePlanForMerchant } from "../src/services/entitlement.service.js";
+import { assertSharedStateRestored, sharedState } from "./helpers/shared-state.js";
 
@@ -57,2 +58,6 @@ await prisma.merchantSubscription.deleteMany({ where: { plan: { code: { in: TEST
 await prisma.plan.deleteMany({ where: { code: { in: TEST_PLANS } } });
+// Review batch 12: this suite edits the seeded plans (growth's price and store limit) through
+// the owner's screen. It used to leave them edited for every suite after it.
+const sharedBefore = await sharedState(prisma);
+const seededPlans = await prisma.plan.findMany({ include: { features: true } });
 
@@ -619,2 +624,19 @@ try {
   await prisma.plan.deleteMany({ where: { code: { in: TEST_PLANS } } });
+  await prisma.plan.updateMany({ data: { isRecommended: false } }); // at most one, so clear first
+  for (const plan of seededPlans) {
+    const { features, id, createdAt, updatedAt, ...fields } = plan;
+    void createdAt;
+    void updatedAt;
+    await prisma.plan.update({ where: { id }, data: fields });
+    await prisma.planFeature.deleteMany({
+      where: { planId: id, featureCode: { notIn: features.map((row) => row.featureCode) } },
+    });
+    for (const feature of features)
+      await prisma.planFeature.upsert({
+        where: { planId_featureCode: { planId: id, featureCode: feature.featureCode } },
+        update: { limitValue: feature.limitValue },
+        create: { planId: id, featureCode: feature.featureCode, limitValue: feature.limitValue },
+      });
+  }
+  await assertSharedStateRestored(prisma, sharedBefore, "phase 16");
   await new Promise<void>((resolve) => server.close(() => resolve()));
```

</details>

