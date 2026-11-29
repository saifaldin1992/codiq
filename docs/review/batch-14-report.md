# تقرير الدفعة ١٤ — سهولة التطوير وإيجاد الأخطاء

## الخلاصة

مطوّر يفتح المستودع لأوّل مرّة صار يجد، دون أن يسأل أحداً (السجلّ: [batch-14-developability.md](batch-14-developability.md)):

| يريد أن يعرف | يفتح | يبقى صادقاً بـ |
|---|---|---|
| أين كلّ شيء ومن يعتمد على من | [`docs/CODE_MAP.md`](../CODE_MAP.md) — ٥٩ مجلّداً | `pnpm code:map:check` |
| ما في وحدة: مساراتها وجداولها واختباراتها | `README.md` في كلّ وحدة من الـ١٧ | `pnpm module:readmes:check` |
| من رسالة خطأ إلى السطر والاختبار | [`docs/DEBUGGING.md`](../DEBUGGING.md) — ٤٣٨ رمزاً | `pnpm debug:index:check` |
| هل كسرتُ شيئاً | `pnpm verify` — ٨٤ فحصاً، وبالعربيّ ما فشل ومن أين يبدأ | — |

والقواعد التي كانت تصمد صدفةً صارت مفروضة: **من يستورد ممّن** (`pnpm deps:guard`، صفر مخالفة) و**رمز خطأ واحد لمعنى واحد** (`pnpm error:codes`).

أُغلقت بتشغيل محلّيّ لكلّ خطوات CI على قاعدة جديدة من الهجرات: **٢٢٢ خطوة نجحت كلّها**.

| ما وُجد | ما صار |
|---|---|
| `PLATFORM_COUPON_NOT_HELD` بمعنيين («ليس في كوبوناتك» و«لحسابات السوق فقط») | قُسم؛ الثاني `PLATFORM_COUPON_ACCOUNT_ONLY`، واختبار لمساره الذي لم يكن له اختبار |
| **كاشف غير المستعمل كان أعمى عن ٢٥٠ تصديراً** خلف `await import(...)` في الاختبارات | يقرأ الأسماء المفكوكة؛ ٢١١ صارت داخليّة، ٥٣ حُذفت من ملفّات التجميع، ١٨ حُذفت كلّيّاً (منها ثلاث وسائط تحقّق ودالّتا استرجاع لا يناديها أحد) |
| ١٢ تعليقاً يشير إلى رقم سطر تقادم | كلٌّ يسمّي ما كان يشير إليه |
| حارس الاعتماد لم يقرأ `import "…"` العاري | يقرؤه — أُمسكت الكسور الستّة المتعمَّدة |

**قرار للمالك:** الشاشات لا تعرض `requestId` للمستخدم، فلا يستطيع ذكره حين يبلّغ عن خطأ. عرضه (رقم مرجع صغير تحت رسالة الخطأ) تغيير في الواجهة.

**لا تغيير يراه الناس** — عدا رمز خطأ واحد في مسار لا تقرؤه شاشة.

**الكومِتات:** ٥ · **الملفّات:** ١٣٦ · **أسطر أُضيفت:** ٢٬٧٤٤ · **أسطر حُذفت:** ٧٢٣

المدى: `b377cf8..HEAD` — أعيد توليده بـ `node tools/review-report.mjs --from b377cf8 --to HEAD …`

## b377cf8 — test(guard): who may import whom, written down and enforced (review batch 14)

التاريخ: 2026-11-29

> The import graph (2,291 in-repo imports) keeps a shape nothing enforced: the
> client and the server never import each other, shared/ belongs to neither,
> services import neither routes nor modules, and the 43 imports between
> modules all reach the other module's top-level files, never its folders or
> its index/routes. Zero violations — and one convenient import would break it.
> dependency-rules.guard.mjs (pnpm deps:guard, in CI) holds the six rules.
> Each was broken on purpose: the first three survived, because the guard read
> only `import ... from` and the breaks were bare `import "..."`, a dependency
> too; with that form read, all six fail it. Opens the batch 14 log.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 614–616 |
| `docs/GUARDS_AND_RATCHETS.md` | عُدّل | 1 | 0 | — ← 120 |
| `docs/review/batch-14-developability.md` | أُضيف | 20 | 0 | — ← 1–20 |
| `package.json` | عُدّل | 1 | 0 | — ← 178 |
| `phase1-backend/tests/dependency-rules.guard.mjs` | أُضيف | 95 | 0 | — ← 1–95 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index bdf9109..fce1edc 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -613,2 +613,5 @@ jobs:
         run: pnpm ci:wiring
+
+      - name: Guard — who may import whom (review batch 14)
+        run: pnpm deps:guard
       - name: Integration — a rate limit whose key the caller chooses is not a limit (ق-194)
diff --git a/docs/GUARDS_AND_RATCHETS.md b/docs/GUARDS_AND_RATCHETS.md
index eba8c03..d86e848 100644
--- a/docs/GUARDS_AND_RATCHETS.md
+++ b/docs/GUARDS_AND_RATCHETS.md
@@ -119,2 +119,3 @@
 | `ci-wiring` | `pnpm ci:wiring` — كلّ ملفّ اختبار في `phase1-backend/tests` يشغّله CI: خطوةٌ تسمّيه، أو سكربتٌ تشغّله خطوة، أو اختبارٌ يشغّله CI يستورده؛ وما يُشغَّل باليد مكتوب السبب (مراجعة الدفعة ١٢، وُجد `pc1` بلا خطوة) |
+| `dependency-rules` | `pnpm deps:guard` — من يستورد ممّن: الواجهة لا تستورد الخادم ولا العكس، و`shared/` لأيٍّ منهما، والخدمات لا تستورد المسارات ولا الوحدات، والوحدة لا تصل إلى وحدة أخرى إلّا عبر ملفّاتها العليا — لا مجلّداتها ولا `index.ts`/`routes.ts` (مراجعة الدفعة ١٤؛ صفر مخالفة عند الكتابة) |
 | `inline-components` | `pnpm inline:components` — لا مكوّن يُعرَّف داخل جسم مكوّن آخر، وإلّا أُعيد تركيبه مع كلّ عرض وضاع ما كُتب فيه (مراجعة الدفعة ٧، ت-٦) |
diff --git a/docs/review/batch-14-developability.md b/docs/review/batch-14-developability.md
new file mode 100644
index 0000000..b16d848
--- /dev/null
+++ b/docs/review/batch-14-developability.md
@@ -0,0 +1,20 @@
+# سجلّ الدفعة ١٤ — سهولة التطوير وإيجاد الأخطاء
+
+النطاق (الخطّة §٩): مطوّر يفتح المستودع لأوّل مرّة فيعرف أين كلّ شيء، وكيف يضيف ميزة، ومن أين يبدأ حين يظهر خطأ — دون أن يسأل أحداً.
+
+| البند | ما صار |
+|---|---|
+| ١. خريطة الكود | — |
+| ٢. دليل لكلّ وحدة | — |
+| ٣. قاعدة الاعتماد مكتوبة ومفروضة | ح-١ |
+| ٤. دليل تتبّع الأخطاء وفهرس الرموز | — |
+| ٥. أسماء تقول ما تفعل | — |
+| ٦. التعليقات | — |
+| ٧. أمر واحد يشرح نفسه (`pnpm verify`) | — |
+
+## ح-١ — من يستورد ممّن
+
+قيس رسم الاستيراد كلّه (٢٬٢٩١ استيراداً بين ملفّات المستودع): الواجهة لا تستورد الخادم ولا العكس، والخدمات لا تستورد المسارات ولا الوحدات، و٤٣ استيراداً بين الوحدات كلّها إلى ملفّات الوحدة العليا (`cart.service.ts`) لا إلى مجلّداتها. **صفر مخالفة** — والقاعدة لم تكن مكتوبة ولا مفروضة، فاستيرادٌ واحد مريح يكسرها.
+
+- الحارس: `dependency-rules.guard.mjs` (`pnpm deps:guard`)، ستّ قواعد.
+- جُرّب بكسر كلّ قاعدة عمداً: **الأوّل لم يُمسك** — الحارس كان يقرأ `import … from` وحده، والكسر كان استيراداً عارياً `import "…"` (وهو اعتماد أيضاً). وُسِّع النمط، فأُمسكت الستّ.
diff --git a/package.json b/package.json
index 6af1b41..4544eaf 100644
--- a/package.json
+++ b/package.json
@@ -177,2 +177,3 @@
     "ci:wiring": "node phase1-backend/tests/ci-wiring.guard.mjs",
+    "deps:guard": "node phase1-backend/tests/dependency-rules.guard.mjs",
     "ratelimit:key": "node --import tsx phase1-backend/tests/rate-limit-key.integration.mjs",
diff --git a/phase1-backend/tests/dependency-rules.guard.mjs b/phase1-backend/tests/dependency-rules.guard.mjs
new file mode 100644
index 0000000..d80f9e8
--- /dev/null
+++ b/phase1-backend/tests/dependency-rules.guard.mjs
@@ -0,0 +1,95 @@
+/**
+ * Review batch 14 — who may import whom.
+ *
+ * The code keeps a shape that is easy to break by one convenient import and hard to restore
+ * after: the client and the server are two programs; the shared folder belongs to neither; the
+ * services sit below the routes and below the modules that mount on top of them; and a module
+ * reaches another only through the files at its top (`cart.service.ts`), never into its
+ * folders (`cart/rules.ts`) and never through its mounting (`index.ts`, `routes.ts`). All of it
+ * held when this guard was written (2026-11-29, 0 violations); this keeps it holding.
+ *
+ * To change a rule, change it here with the reason — and say so in docs/CODE_MAP.md.
+ */
+import assert from "node:assert/strict";
+import fs from "node:fs";
+import path from "node:path";
+import { fileURLToPath } from "node:url";
+
+const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
+// `import x from "…"`, `export … from "…"`, `import("…")`, and a bare `import "…"` (a
+// dependency too, for its side effects).
+const SPECIFIER =
+  /(?:import|export)[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|^\s*import\s*["']([^"']+)["']/gm;
+
+function* sources(dir) {
+  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
+    const relative = `${dir}/${entry.name}`;
+    if (entry.isDirectory()) yield* sources(relative);
+    else if (/\.(ts|tsx)$/.test(entry.name)) yield relative;
+  }
+}
+
+/** Where an import points, as a repository path — or null for a package. */
+function target(from, specifier) {
+  if (specifier.startsWith("."))
+    return path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
+  if (specifier.startsWith("@/")) return `client/src/${specifier.slice(2)}`;
+  if (specifier.startsWith("@shared/")) return `shared/${specifier.slice(8)}`;
+  return null;
+}
+
+const MODULE = /^phase1-backend\/src\/modules\/([^/]+)\/(.+)$/;
+const RULES = [
+  [
+    "the client never imports the server",
+    (f, t) => f.startsWith("client/") && /^(phase1-backend|server)\//.test(t),
+  ],
+  [
+    "the server never imports the client",
+    (f, t) => !f.startsWith("client/") && t.startsWith("client/"),
+  ],
+  [
+    "shared/ belongs to neither program",
+    (f, t) => f.startsWith("shared/") && /^(client|phase1-backend|server)\//.test(t),
+  ],
+  [
+    "a service never imports a route or the app",
+    (f, t) =>
+      f.startsWith("phase1-backend/src/services/") &&
+      /^phase1-backend\/src\/http\/(routes\/|app)/.test(t),
+  ],
+  [
+    "a service never imports a module (modules mount on top of the services)",
+    (f, t) =>
+      f.startsWith("phase1-backend/src/services/") && t.startsWith("phase1-backend/src/modules/"),
+  ],
+  [
+    "a module reaches another only through its top-level files, not its folders or its mounting",
+    (f, t) => {
+      const [from, to] = [MODULE.exec(f), MODULE.exec(t)];
+      if (!from || !to || from[1] === to[1]) return false;
+      return to[2].includes("/") || /^(index|routes)(\.[jt]s)?$/.test(to[2]);
+    },
+  ],
+];
+
+const broken = [];
+let imports = 0;
+for (const root of ["client/src", "phase1-backend/src", "shared", "server"]) {
+  if (!fs.existsSync(path.join(ROOT, root))) continue;
+  for (const file of sources(root)) {
+    for (const match of fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(SPECIFIER)) {
+      const to = target(file, match[1] ?? match[2] ?? match[3]);
+      if (!to) continue;
+      imports += 1;
+      for (const [rule, breaks] of RULES)
+        if (breaks(file, to)) broken.push(`${rule}: ${file} → ${to}`);
+    }
+  }
+}
+assert.ok(imports > 1000, `the guard reads the imports (found ${imports})`);
+assert.deepEqual(broken, [], `Imports that break the dependency rules:\n  ${broken.join("\n  ")}`);
+
+console.log(
+  JSON.stringify({ suite: "dependency-rules", status: "passed", imports, rules: RULES.length })
+);
```

</details>

## 1e94977 — docs: the code map, generated from the import graph so it cannot drift (review batch 14)

التاريخ: 2026-11-29

> docs/CODE_MAP.md lists 59 folders in five tables — the client, the server,
> its services, its modules, and what sits around them. What each is FOR is
> one line written by hand in tools/code-map.mjs (read from the head comment
> of the folder's largest file); how many files and lines it holds, what it
> imports and what imports it are read from the code.
> pnpm code:map:check (in CI) fails if the code changed and the map was not
> regenerated, if a folder directly under client/src, phase1-backend/src,
> services, modules or http has no line, or if a line names a folder that is
> gone. The map showed one backwards import (lib/use-reorder.ts reads the
> storefront provider from components); it is a React hook over that context,
> and moving it would only flip the arrow elsewhere — left, and written down.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 617–619 |
| `docs/CODE_MAP.md` | أُضيف | 95 | 0 | — ← 1–95 |
| `docs/GUARDS_AND_RATCHETS.md` | عُدّل | 1 | 0 | — ← 121 |
| `docs/review/batch-14-developability.md` | عُدّل | 8 | 1 | 7 ← 7، — ← 21–27 |
| `package.json` | عُدّل | 2 | 0 | — ← 179–180 |
| `tools/code-map.mjs` | أُضيف | 252 | 0 | — ← 1–252 |

<details><summary>كلّ سطر تغيّر (قبل/بعد)</summary>

```diff
diff --git a/.github/workflows/ci.yml b/.github/workflows/ci.yml
index fce1edc..72fbd12 100644
--- a/.github/workflows/ci.yml
+++ b/.github/workflows/ci.yml
@@ -616,2 +616,5 @@ jobs:
         run: pnpm deps:guard
+
+      - name: Guard — the code map is the code (review batch 14)
+        run: pnpm code:map:check
       - name: Integration — a rate limit whose key the caller chooses is not a limit (ق-194)
diff --git a/docs/CODE_MAP.md b/docs/CODE_MAP.md
new file mode 100644
index 0000000..b3702d6
--- /dev/null
+++ b/docs/CODE_MAP.md
@@ -0,0 +1,95 @@
+# خريطة الكود
+
+<!-- مولَّد: node tools/code-map.mjs — لا يُحرَّر باليد. «لماذا هو» يُكتب في الأداة؛ الباقي يُقرأ من الكود. -->
+
+أين كلّ شيء، ومن يعتمد على من. كيف يعمل النظام: [ARCHITECTURE.md](ARCHITECTURE.md). كيف تضيف وحدة: [`phase1-backend/src/modules/README.md`](../phase1-backend/src/modules/README.md). من رسالة خطأ إلى السطر: [DEBUGGING.md](DEBUGGING.md).
+
+**قواعد الاعتماد** (يفرضها `pnpm deps:guard`): الواجهة والخادم لا يستورد أحدهما الآخر؛ `shared/` لأيٍّ منهما؛ الخدمات لا تستورد المسارات ولا الوحدات؛ والوحدة لا تصل إلى أخرى إلّا عبر ملفّاتها العليا.
+
+«الأسطر» بلا الفارغة. «يستورد من» و«يستورده»: المجلّدات المجاورة في هذا الجدول.
+
+## الواجهة
+
+| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
+|---|---|---|---|---|---|
+| `client/src` | نقطة دخول الواجهة والتوجيه | 2 | 329 | components، components/ui، contexts، lib، pages | — |
+| `client/src/components` | مكوّنات لوحات التاجر والمالك: كلّ شاشة وأجزاؤها | 127 | 35989 | components/ui، config، hooks، lib | client/src، dashboard، lib، pages |
+| `client/src/components/ui` | مكتبة المكوّنات الأساسيّة (أزرار، نوافذ، حقول) — ما بقي منها مستعملاً | 15 | 1380 | hooks، lib | client/src، components، pages |
+| `client/src/config` | مصدر القوائم الواحد لكلّ لوحة، ومرآة رموز الصلاحيّات | 2 | 900 | — | components، pages |
+| `client/src/contexts` | مزوّد الصفحة الفاتحة | 1 | 13 | — | client/src |
+| `client/src/dashboard` | جدول شاشات لوحة التاجر: المسار ← الشاشة | 1 | 154 | components | pages |
+| `client/src/hooks` | خطّافات React المشتركة | 3 | 132 | — | components، components/ui |
+| `client/src/lib` | أدوات الواجهة: الطلب الواحد، وقراءة القوائم بالصفحات، ووقت بغداد، والتصدير | 19 | 3111 | components | client/src، components، components/ui، market، pages، phase1-backend/tests |
+| `client/src/market` | واجهة السوق للمتسوّق: الصفحات والمكوّنات والسلّة والحساب | 61 | 12880 | lib، shared | — |
+| `client/src/pages` | الصفحات: لوحة التاجر ولوحة المالك وصفحة المتجر والكاشير — كلّ مسار صفحة | 35 | 11454 | components، components/ui، config، dashboard، lib، shared | client/src |
+
+## الخادم
+
+| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
+|---|---|---|---|---|---|
+| `phase1-backend/src` | نقطة دخول الخادم والإعداد | 2 | 117 | config، db، http، logging | phase1-backend/scripts، auth، demo، http، http/routes، modules/market-account، notifications، services/search، phase1-backend/tests |
+| `phase1-backend/src/auth` | الهويّات الخمس وجلساتها والصلاحيّات وكلمات المرور والعامل الثاني | 11 | 2553 | phase1-backend/src، db، demo، events، http، logging، services | phase1-backend/scripts، demo، http، http/routes، http/schemas، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/platform-modules، notifications، services، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/soft-delete، services/storage، services/storefront، phase1-backend/tests |
+| `phase1-backend/src/backup` | النسخ الاحتياطيّ المشفّر | 3 | 749 | — | phase1-backend/scripts |
+| `phase1-backend/src/config` | تقرير إعداد النشر | 1 | 410 | — | phase1-backend/scripts، phase1-backend/src، http |
+| `phase1-backend/src/db` | عميل القاعدة وإعادة المعاملة الخاسرة | 3 | 140 | — | phase1-backend/scripts، phase1-backend/src، auth، http، http/routes، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، notifications، services، services/availability، services/delivery، services/entitlement، services/finance، services/password-reset، services/search، services/soft-delete، services/storefront، phase1-backend/tests |
+| `phase1-backend/src/demo` | وضع العرض | 1 | 139 | phase1-backend/src، auth | phase1-backend/scripts، auth، http، services، services/soft-delete |
+| `phase1-backend/src/events` | أحداث المجال: ميزة تتفاعل مع أخرى دون أن تعدّلها | 1 | 103 | logging | auth، modules، modules/platform-modules، services، services/entitlement، services/finance، services/storefront، server |
+| `phase1-backend/src/http` | تطبيق Express: الوسائط، وترجمة الأخطاء، والوثيقة المولَّدة | 12 | 2034 | phase1-backend/src، auth، config، db، demo، logging، modules، notifications، observability، services، services/search، services/soft-delete | phase1-backend/src، auth، http/routes، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/platform-modules، phase1-backend/tests، server |
+| `phase1-backend/src/http/routes` | مسارات الواجهة: كلّ مسار يتحقّق من الجلسة والصلاحيّة ثمّ ينادي خدمة | 28 | 5723 | phase1-backend/src، auth، db، http، http/schemas، notifications، services، services/soft-delete | modules |
+| `phase1-backend/src/http/schemas` | مخطّطات zod لأجسام الطلبات — ومنها تتولّد وثيقة الواجهة | 33 | 1910 | auth، services | http/routes، services |
+| `phase1-backend/src/jobs` | النبض الواحد لكلّ المهامّ المجدولة | 2 | 180 | logging | notifications، server |
+| `phase1-backend/src/logging` | السجلّ المنظَّم وإخفاء البيانات الحسّاسة | 3 | 440 | — | phase1-backend/src، auth، events، http، jobs، modules/market-account، modules/market-partner، modules/market-payments، modules/market-visual، notifications، observability، services، services/soft-delete، services/storage، server |
+| `phase1-backend/src/modules` | سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس | 3 | 337 | events، http/routes، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/platform-modules | http، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/platform-modules |
+| `phase1-backend/src/notifications` | الإشعارات: صندوق الإرسال والعامل والمزوّدون | 15 | 2977 | phase1-backend/src، auth، db، jobs، logging، modules/market-catalog، modules/market-stores، services، services/delivery، services/soft-delete | phase1-backend/scripts، http، http/routes، services، services/password-reset، services/storefront، phase1-backend/tests |
+| `phase1-backend/src/observability` | المراقب الخارجيّ (Sentry) | 1 | 148 | logging | http، server |
+| `phase1-backend/src/services` | منطق المنصّة: الطلبات والمخزون والمال والمتجر والفريق — تحت المسارات والوحدات | 83 | 19523 | auth، db، demo، events، http/schemas، logging، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/search، services/soft-delete، services/storage، services/storefront | phase1-backend/scripts، auth، http، http/routes، http/schemas، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/soft-delete، services/storage، services/storefront، phase1-backend/tests، server |
+
+## خدمات الخادم
+
+| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
+|---|---|---|---|---|---|
+| `phase1-backend/src/services` | منطق المنصّة: الطلبات والمخزون والمال والمتجر والفريق — تحت المسارات والوحدات | 83 | 19523 | auth، db، demo، events، http/schemas، logging، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/search، services/soft-delete، services/storage، services/storefront | phase1-backend/scripts، auth، http، http/routes، http/schemas، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، notifications، services/availability، services/delivery، services/entitlement، services/finance، services/orders، services/password-reset، services/soft-delete، services/storage، services/storefront، phase1-backend/tests، server |
+| `phase1-backend/src/services/availability` | حالة المتجر والخدمات والصيانة | 5 | 1054 | auth، db، services | services |
+| `phase1-backend/src/services/delivery` | التوصيل والتحصيل عند الباب: الحقول، والتسليم، وكشف المندوب، والتسوية | 4 | 516 | auth، db، services | notifications، services |
+| `phase1-backend/src/services/entitlement` | الخطط وحدودها ونسخها، والاشتراكات | 5 | 1061 | auth، db، events، services، services/soft-delete | services، phase1-backend/tests |
+| `phase1-backend/src/services/finance` | دفتر القيود والتسويات والتقارير الماليّة | 3 | 631 | auth، db، events، services | services |
+| `phase1-backend/src/services/orders` | تصفية تصدير الطلبات | 1 | 50 | auth، services | services |
+| `phase1-backend/src/services/password-reset` | استعادة كلمة المرور | 3 | 608 | auth، db، notifications، services | services |
+| `phase1-backend/src/services/search` | البحث العربيّ في القاعدة | 3 | 599 | phase1-backend/src، db | http، modules/market-catalog، modules/market-help، services، services/storefront |
+| `phase1-backend/src/services/soft-delete` | سلّة المحذوفات: الحذف والاسترجاع والتفريغ وسجلّ التدقيق | 6 | 2255 | auth، db، demo، logging، services | http، http/routes، notifications، services، services/entitlement، services/storefront، phase1-backend/tests |
+| `phase1-backend/src/services/storage` | تخزين الملفّات (الصور والوصفات والمرفقات) على S3 | 6 | 562 | auth، logging، services | services |
+| `phase1-backend/src/services/storefront` | واجهة المتجر: السلّة والدفع والطلبات والزبون | 7 | 2583 | auth، db، events، notifications، services، services/search، services/soft-delete | services |
+
+## الوحدات
+
+| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
+|---|---|---|---|---|---|
+| `phase1-backend/src/modules` | سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس | 3 | 337 | events، http/routes، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/platform-modules | http، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-geo، modules/market-help، modules/market-home، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-stores، modules/market-support، modules/market-visual، modules/market-wheel، modules/platform-modules |
+| `phase1-backend/src/modules/market-account` | السوق — حساب المتسوّق وعناوينه ودخوله | 6 | 883 | phase1-backend/src، auth، db، http، logging، modules، modules/market-catalog، modules/market-stores، services | modules، modules/market-cart، modules/market-help، modules/market-orders، modules/market-partner، modules/market-payments، modules/market-reels، modules/market-rewards، modules/market-support، modules/market-wheel |
+| `phase1-backend/src/modules/market-campaigns` | السوق — الحملات والعروض بالساعة | 7 | 806 | auth، db، http، modules، modules/market-catalog، modules/market-stores، services | modules |
+| `phase1-backend/src/modules/market-cart` | السوق — السلّة الموحّدة والدفع لكلّ متجر | 12 | 1384 | auth، db، http، modules، modules/market-account، modules/market-orders، modules/market-payments، modules/market-rewards، modules/market-stores، services | modules، modules/market-partner |
+| `phase1-backend/src/modules/market-catalog` | السوق — المنتجات والأصناف والبحث | 8 | 1094 | auth، db، http، modules، modules/market-payments، modules/market-stores، services، services/search | modules، modules/market-account، modules/market-campaigns، modules/market-help، modules/market-home، modules/market-reels، modules/market-stores، modules/market-visual، notifications |
+| `phase1-backend/src/modules/market-geo` | السوق — المحافظات والمناطق والقرب | 3 | 55 | db، http، modules، services | modules |
+| `phase1-backend/src/modules/market-help` | السوق — المساعدة والتواصل والملاحظات | 6 | 1137 | auth، db، http، modules، modules/market-account، modules/market-catalog، modules/market-stores، services، services/search | modules |
+| `phase1-backend/src/modules/market-home` | السوق — الصفحة الرئيسة: البانرات والمجموعات والأقسام | 5 | 1203 | auth، db، http، modules، modules/market-catalog، services | modules |
+| `phase1-backend/src/modules/market-orders` | السوق — ما بعد البيع: المراحل والإلغاء والإرجاع والتقييم | 8 | 860 | auth، db، http، modules، modules/market-account، services | modules، modules/market-cart |
+| `phase1-backend/src/modules/market-partner` | السوق — دخول التطبيق الشريك وروابط الدفع | 7 | 627 | auth، db، http، logging، modules، modules/market-account، modules/market-cart، modules/market-stores، services | modules |
+| `phase1-backend/src/modules/market-payments` | السوق — الدفع بالبطاقة والتقسيط | 11 | 1057 | auth، db، http، logging، modules، modules/market-account، services | phase1-backend/scripts، modules، modules/market-cart، modules/market-catalog |
+| `phase1-backend/src/modules/market-reels` | السوق — المقاطع القصيرة | 4 | 663 | auth، db، http، modules، modules/market-account، modules/market-catalog، services | modules |
+| `phase1-backend/src/modules/market-rewards` | السوق — الكوبونات والنقاط والمستويات | 8 | 741 | auth، db، http، modules، modules/market-account، modules/market-stores، services | modules، modules/market-cart، modules/market-wheel |
+| `phase1-backend/src/modules/market-stores` | السوق — دليل المتاجر وصفحة المتجر وترتيبه | 10 | 1959 | auth، db، http، modules، modules/market-catalog، services | modules، modules/market-account، modules/market-campaigns، modules/market-cart، modules/market-catalog، modules/market-help، modules/market-partner، modules/market-rewards، notifications |
+| `phase1-backend/src/modules/market-support` | السوق — تذاكر الدعم ومرفقاتها | 4 | 884 | auth، db، http، modules، modules/market-account، services | modules |
+| `phase1-backend/src/modules/market-visual` | السوق — البحث بالصورة | 4 | 281 | auth، db، http، logging، modules، modules/market-catalog، services | phase1-backend/scripts، modules |
+| `phase1-backend/src/modules/market-wheel` | السوق — عجلة الجوائز | 7 | 932 | auth، db، http، modules، modules/market-account، modules/market-rewards، services | modules |
+| `phase1-backend/src/modules/platform-modules` | تشغيل الوحدات وإيقافها من لوحة المالك | 3 | 42 | auth، events، http، modules | modules |
+
+## حول البرنامجين
+
+| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |
+|---|---|---|---|---|---|
+| `phase1-backend/scripts` | سكربتات التشغيل: توليد الوثيقة، والبذر، والنسخ | 16 | 4887 | phase1-backend/src، auth، backup، config، db، demo، modules/market-payments، modules/market-visual، notifications، services | phase1-backend/tests |
+| `phase1-backend/tests` | الاختبارات والحرّاس — كلّها يشغّلها CI (`ci-wiring`) | 224 | 77883 | lib، phase1-backend/scripts، phase1-backend/src، auth، db، http، notifications، services، services/entitlement، services/soft-delete | — |
+| `prisma` | مخطّط القاعدة وهجراتها (ما بعد `RELEASED` لم يُنشر) | 110 | 9837 | — | — |
+| `server` | العمليّتان في الحاوية: الخادم وعامل الإشعارات | 2 | 423 | events، http، jobs، logging، observability، services | — |
+| `shared` | ما يتشاركه البرنامجان: توحيد النصّ العربيّ للبحث | 1 | 188 | — | market، pages |
+| `tools` | أدوات المراجعة: الشكل، والتكرار، وغير المستعمل، والمدقّق، والتقرير، وهذه الخريطة | 7 | 1294 | — | — |
diff --git a/docs/GUARDS_AND_RATCHETS.md b/docs/GUARDS_AND_RATCHETS.md
index d86e848..29fa1d8 100644
--- a/docs/GUARDS_AND_RATCHETS.md
+++ b/docs/GUARDS_AND_RATCHETS.md
@@ -120,2 +120,3 @@
 | `dependency-rules` | `pnpm deps:guard` — من يستورد ممّن: الواجهة لا تستورد الخادم ولا العكس، و`shared/` لأيٍّ منهما، والخدمات لا تستورد المسارات ولا الوحدات، والوحدة لا تصل إلى وحدة أخرى إلّا عبر ملفّاتها العليا — لا مجلّداتها ولا `index.ts`/`routes.ts` (مراجعة الدفعة ١٤؛ صفر مخالفة عند الكتابة) |
+| `code-map` | `pnpm code:map:check` — `docs/CODE_MAP.md` يطابق الكود: يُولَّد من رسم الاستيراد، ولكلّ مجلّد سطرٌ يقول لماذا هو (مراجعة الدفعة ١٤) |
 | `inline-components` | `pnpm inline:components` — لا مكوّن يُعرَّف داخل جسم مكوّن آخر، وإلّا أُعيد تركيبه مع كلّ عرض وضاع ما كُتب فيه (مراجعة الدفعة ٧، ت-٦) |
diff --git a/docs/review/batch-14-developability.md b/docs/review/batch-14-developability.md
index b16d848..96b2a3f 100644
--- a/docs/review/batch-14-developability.md
+++ b/docs/review/batch-14-developability.md
@@ -6,3 +6,3 @@
 |---|---|
-| ١. خريطة الكود | — |
+| ١. خريطة الكود | ح-٢ |
 | ٢. دليل لكلّ وحدة | — |
@@ -20 +20,8 @@
 - جُرّب بكسر كلّ قاعدة عمداً: **الأوّل لم يُمسك** — الحارس كان يقرأ `import … from` وحده، والكسر كان استيراداً عارياً `import "…"` (وهو اعتماد أيضاً). وُسِّع النمط، فأُمسكت الستّ.
+
+## ح-٢ — خريطة الكود، مولَّدة
+
+`docs/CODE_MAP.md` من `tools/code-map.mjs`: ٥٩ مجلّداً في خمسة جداول (الواجهة، الخادم، خدمات الخادم، الوحدات، وما حولهما). «لماذا هو» سطرٌ مكتوب باليد في الأداة — قُرئ من تعليق أكبر ملفّات المجلّد لا من الذاكرة — والباقي من الكود: عدد الملفّات والأسطر، وما يستورده المجلّد، ومن يستورده.
+
+- لا تتقادم: `pnpm code:map:check` في CI يُسقط البناء إن تغيّر الكود ولم تُولَّد، أو ظهر مجلّد بلا سطر (كلّ مجلّد مباشر تحت `client/src` و`phase1-backend/src` و`services` و`modules` و`http`؛ ما هو أعمق جزءٌ من أبيه)، أو بقي سطر لمجلّد زال.
+- كشفت الخريطة استيراداً عكسيّاً واحداً: `client/src/lib/use-reorder.ts` يستورد `StorefrontProvider` من `components`. خطّاف React يقرأ سياق المزوّد؛ نقله إلى `hooks/` يقلب الاتّجاه هناك فقط — تُرك، مكتوباً.
diff --git a/package.json b/package.json
index 4544eaf..5141514 100644
--- a/package.json
+++ b/package.json
@@ -178,2 +178,4 @@
     "deps:guard": "node phase1-backend/tests/dependency-rules.guard.mjs",
+    "code:map": "node tools/code-map.mjs",
+    "code:map:check": "node tools/code-map.mjs --check",
     "ratelimit:key": "node --import tsx phase1-backend/tests/rate-limit-key.integration.mjs",
diff --git a/tools/code-map.mjs b/tools/code-map.mjs
new file mode 100644
index 0000000..b408e24
--- /dev/null
+++ b/tools/code-map.mjs
@@ -0,0 +1,252 @@
+/**
+ * The code map (review plan §9.1) — `docs/CODE_MAP.md`, generated so it cannot drift.
+ *
+ * What a folder is FOR is written by hand, once, below. Everything else is read from the
+ * code: how many files and lines it holds, which folders it imports, which import it. A
+ * folder with code in it and no line here fails `--check`, so a new folder cannot enter the
+ * repository unexplained; a line for a folder that is gone fails too.
+ *
+ *   node tools/code-map.mjs           write docs/CODE_MAP.md
+ *   node tools/code-map.mjs --check   fail if it is stale (CI)
+ */
+import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
+import path from "node:path";
+
+const OUT = "docs/CODE_MAP.md";
+
+/** Folder → what it is for. A file belongs to the longest folder here that contains it. */
+const UNITS = {
+  // the client
+  "client/src/pages": "الصفحات: لوحة التاجر ولوحة المالك وصفحة المتجر والكاشير — كلّ مسار صفحة",
+  "client/src/components": "مكوّنات لوحات التاجر والمالك: كلّ شاشة وأجزاؤها",
+  "client/src/components/ui":
+    "مكتبة المكوّنات الأساسيّة (أزرار، نوافذ، حقول) — ما بقي منها مستعملاً",
+  "client/src/market": "واجهة السوق للمتسوّق: الصفحات والمكوّنات والسلّة والحساب",
+  "client/src/dashboard": "جدول شاشات لوحة التاجر: المسار ← الشاشة",
+  "client/src/config": "مصدر القوائم الواحد لكلّ لوحة، ومرآة رموز الصلاحيّات",
+  "client/src/lib": "أدوات الواجهة: الطلب الواحد، وقراءة القوائم بالصفحات، ووقت بغداد، والتصدير",
+  "client/src/hooks": "خطّافات React المشتركة",
+  "client/src/contexts": "مزوّد الصفحة الفاتحة",
+  "client/src": "نقطة دخول الواجهة والتوجيه",
+  // the server
+  "phase1-backend/src/http/routes":
+    "مسارات الواجهة: كلّ مسار يتحقّق من الجلسة والصلاحيّة ثمّ ينادي خدمة",
+  "phase1-backend/src/http/schemas": "مخطّطات zod لأجسام الطلبات — ومنها تتولّد وثيقة الواجهة",
+  "phase1-backend/src/http": "تطبيق Express: الوسائط، وترجمة الأخطاء، والوثيقة المولَّدة",
+  "phase1-backend/src/services":
+    "منطق المنصّة: الطلبات والمخزون والمال والمتجر والفريق — تحت المسارات والوحدات",
+  "phase1-backend/src/services/availability": "حالة المتجر والخدمات والصيانة",
+  "phase1-backend/src/services/delivery":
+    "التوصيل والتحصيل عند الباب: الحقول، والتسليم، وكشف المندوب، والتسوية",
+  "phase1-backend/src/services/entitlement": "الخطط وحدودها ونسخها، والاشتراكات",
+  "phase1-backend/src/services/finance": "دفتر القيود والتسويات والتقارير الماليّة",
+  "phase1-backend/src/services/orders": "تصفية تصدير الطلبات",
+  "phase1-backend/src/services/password-reset": "استعادة كلمة المرور",
+  "phase1-backend/src/services/search": "البحث العربيّ في القاعدة",
+  "phase1-backend/src/services/soft-delete":
+    "سلّة المحذوفات: الحذف والاسترجاع والتفريغ وسجلّ التدقيق",
+  "phase1-backend/src/services/storage": "تخزين الملفّات (الصور والوصفات والمرفقات) على S3",
+  "phase1-backend/src/services/storefront": "واجهة المتجر: السلّة والدفع والطلبات والزبون",
+  "phase1-backend/src/modules": "سجلّ الوحدات: كلّ ما تركّبه المنصّة فوق الأساس",
+  "phase1-backend/src/modules/market-account": "السوق — حساب المتسوّق وعناوينه ودخوله",
+  "phase1-backend/src/modules/market-campaigns": "السوق — الحملات والعروض بالساعة",
+  "phase1-backend/src/modules/market-cart": "السوق — السلّة الموحّدة والدفع لكلّ متجر",
+  "phase1-backend/src/modules/market-catalog": "السوق — المنتجات والأصناف والبحث",
+  "phase1-backend/src/modules/market-geo": "السوق — المحافظات والمناطق والقرب",
+  "phase1-backend/src/modules/market-help": "السوق — المساعدة والتواصل والملاحظات",
+  "phase1-backend/src/modules/market-home": "السوق — الصفحة الرئيسة: البانرات والمجموعات والأقسام",
+  "phase1-backend/src/modules/market-orders":
+    "السوق — ما بعد البيع: المراحل والإلغاء والإرجاع والتقييم",
+  "phase1-backend/src/modules/market-partner": "السوق — دخول التطبيق الشريك وروابط الدفع",
+  "phase1-backend/src/modules/market-payments": "السوق — الدفع بالبطاقة والتقسيط",
+  "phase1-backend/src/modules/market-reels": "السوق — المقاطع القصيرة",
+  "phase1-backend/src/modules/market-rewards": "السوق — الكوبونات والنقاط والمستويات",
+  "phase1-backend/src/modules/market-stores": "السوق — دليل المتاجر وصفحة المتجر وترتيبه",
+  "phase1-backend/src/modules/market-support": "السوق — تذاكر الدعم ومرفقاتها",
+  "phase1-backend/src/modules/market-visual": "السوق — البحث بالصورة",
+  "phase1-backend/src/modules/market-wheel": "السوق — عجلة الجوائز",
+  "phase1-backend/src/modules/platform-modules": "تشغيل الوحدات وإيقافها من لوحة المالك",
+  "phase1-backend/src/auth": "الهويّات الخمس وجلساتها والصلاحيّات وكلمات المرور والعامل الثاني",
+  "phase1-backend/src/notifications": "الإشعارات: صندوق الإرسال والعامل والمزوّدون",
+  "phase1-backend/src/jobs": "النبض الواحد لكلّ المهامّ المجدولة",
+  "phase1-backend/src/events": "أحداث المجال: ميزة تتفاعل مع أخرى دون أن تعدّلها",
+  "phase1-backend/src/db": "عميل القاعدة وإعادة المعاملة الخاسرة",
+  "phase1-backend/src/logging": "السجلّ المنظَّم وإخفاء البيانات الحسّاسة",
+  "phase1-backend/src/backup": "النسخ الاحتياطيّ المشفّر",
+  "phase1-backend/src/config": "تقرير إعداد النشر",
+  "phase1-backend/src/demo": "وضع العرض",
+  "phase1-backend/src/observability": "المراقب الخارجيّ (Sentry)",
+  "phase1-backend/src": "نقطة دخول الخادم والإعداد",
+  // around them
+  "phase1-backend/tests": "الاختبارات والحرّاس — كلّها يشغّلها CI (`ci-wiring`)",
+  "phase1-backend/scripts": "سكربتات التشغيل: توليد الوثيقة، والبذر، والنسخ",
+  server: "العمليّتان في الحاوية: الخادم وعامل الإشعارات",
+  shared: "ما يتشاركه البرنامجان: توحيد النصّ العربيّ للبحث",
+  prisma: "مخطّط القاعدة وهجراتها (ما بعد `RELEASED` لم يُنشر)",
+  tools: "أدوات المراجعة: الشكل، والتكرار، وغير المستعمل، والمدقّق، والتقرير، وهذه الخريطة",
+};
+
+const EXT = /\.(ts|tsx|mjs|js|sql|prisma)$/;
+function* walk(dir) {
+  for (const entry of readdirSync(dir, { withFileTypes: true })) {
+    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
+    const full = `${dir}/${entry.name}`;
+    if (entry.isDirectory()) yield* walk(full);
+    else if (EXT.test(entry.name)) yield full;
+  }
+}
+const files = Object.keys(UNITS)
+  .filter(
+    (unit) => !Object.keys(UNITS).some((other) => other !== unit && unit.startsWith(`${other}/`))
+  )
+  .filter((root) => existsSync(root))
+  .flatMap((root) => [...walk(root)]);
+const unitOf = (file) =>
+  Object.keys(UNITS)
+    .filter((unit) => file === unit || file.startsWith(`${unit}/`))
+    .sort((a, b) => b.length - a.length)[0];
+
+const SPECIFIER = /(?:import|export)[^'"]*?from\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/gm;
+function target(from, specifier) {
+  if (specifier.startsWith("."))
+    return path.posix.normalize(path.posix.join(path.posix.dirname(from), specifier));
+  if (specifier.startsWith("@/")) return `client/src/${specifier.slice(2)}`;
+  if (specifier.startsWith("@shared/")) return `shared/${specifier.slice(8)}`;
+  return null;
+}
+
+const stats = new Map(
+  Object.keys(UNITS).map((unit) => [
+    unit,
+    { files: 0, lines: 0, uses: new Set(), usedBy: new Set() },
+  ])
+);
+const problems = [];
+for (const file of files) {
+  const unit = unitOf(file);
+  const source = readFileSync(file, "utf8");
+  const row = stats.get(unit);
+  row.files += 1;
+  row.lines += source.split("\n").filter((line) => line.trim()).length;
+  if (!/\.(ts|tsx|mjs|js)$/.test(file)) continue;
+  for (const match of source.matchAll(SPECIFIER)) {
+    const to = target(file, match[1] ?? match[2]);
+    const other = to && unitOf(to);
+    if (other && other !== unit) {
+      row.uses.add(other);
+      stats.get(other).usedBy.add(unit);
+    }
+  }
+}
+for (const [unit, row] of stats)
+  if (row.files === 0) problems.push(`described but empty or gone: ${unit}`);
+// Every folder directly under these must have its own line; a folder deeper than that (a
+// screen split into files, a service split by job) is part of its parent.
+const MAPPED_LEVELS = [
+  "client/src",
+  "phase1-backend/src",
+  "phase1-backend/src/services",
+  "phase1-backend/src/modules",
+  "phase1-backend/src/http",
+];
+for (const file of files) {
+  const level = MAPPED_LEVELS.find(
+    (root) =>
+      path.posix.dirname(file).startsWith(`${root}/`) &&
+      !MAPPED_LEVELS.some(
+        (deeper) =>
+          deeper !== root &&
+          deeper.startsWith(`${root}/`) &&
+          path.posix.dirname(file).startsWith(`${deeper}/`)
+      )
+  );
+  if (!level) continue;
+  const folder = `${level}/${
+    path.posix
+      .dirname(file)
+      .slice(level.length + 1)
+      .split("/")[0]
+  }`;
+  if (!UNITS[folder]) problems.push(`a folder with no line in tools/code-map.mjs: ${folder}`);
+}
+
+const name = (unit) => `\`${unit}\``;
+const list = (set) =>
+  [...set]
+    .sort()
+    .map((unit) => unit.replace(/^(phase1-backend\/src|client\/src)\//, ""))
+    .join("، ") || "—";
+const section = (title, test) => {
+  const rows = [...stats].filter(([unit]) => test(unit)).sort(([a], [b]) => a.localeCompare(b));
+  return [
+    `## ${title}`,
+    "",
+    "| المجلّد | لماذا هو | ملفّات | أسطر | يستورد من | يستورده |",
+    "|---|---|---|---|---|---|",
+    ...rows.map(
+      ([unit, row]) =>
+        `| ${[name(unit), UNITS[unit], row.files, row.lines, list(row.uses), list(row.usedBy)].join(
+          " | "
+        )} |`
+    ),
+    "",
+  ].join("\n");
+};
+
+const text = [
+  "# خريطة الكود",
+  "",
+  [
+    "<!-- مولَّد: node tools/code-map.mjs — لا يُحرَّر باليد. «لماذا هو» يُكتب في ",
+    "الأداة؛ الباقي يُقرأ من الكود. -->",
+  ].join(""),
+  "",
+  [
+    "أين كلّ شيء، ومن يعتمد على من. كيف يعمل النظام: ",
+    "[ARCHITECTURE.md](ARCHITECTURE.md). كيف تضيف وحدة: ",
+    "[`phase1-backend/src/modules/README.md`](../phase1-backend/src/modules/README.md). ",
+    "من رسالة خطأ إلى السطر: [DEBUGGING.md](DEBUGGING.md).",
+  ].join(""),
+  "",
+  [
+    "**قواعد الاعتماد** (يفرضها `pnpm deps:guard`): الواجهة والخادم لا يستورد ",
+    "أحدهما الآخر؛ `shared/` لأيٍّ منهما؛ الخدمات لا تستورد المسارات ولا الوحدات؛ ",
+    "والوحدة لا تصل إلى أخرى إلّا عبر ملفّاتها العليا.",
+  ].join(""),
+  "",
+  "«الأسطر» بلا الفارغة. «يستورد من» و«يستورده»: المجلّدات المجاورة في هذا الجدول.",
+  "",
+  section("الواجهة", (unit) => unit.startsWith("client/")),
+  section(
+    "الخادم",
+    (unit) =>
+      unit.startsWith("phase1-backend/src") &&
+      !unit.includes("/modules/") &&
+      !unit.includes("/services/")
+  ),
+  section("خدمات الخادم", (unit) => unit.startsWith("phase1-backend/src/services")),
+  section("الوحدات", (unit) => unit.startsWith("phase1-backend/src/modules")),
+  section(
+    "حول البرنامجين",
+    (unit) => !unit.startsWith("client/") && !unit.startsWith("phase1-backend/src")
+  ),
+].join("\n");
+
+if (problems.length) {
+  console.error(
+    "✗ the code map has no line for what is in the repository:\n  " +
+      [...new Set(problems)].join("\n  ")
+  );
+  process.exit(1);
+}
+if (process.argv.includes("--check")) {
+  const current = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
+  if (current !== text) {
+    console.error(`✗ ${OUT} is stale — run node tools/code-map.mjs and commit it`);
+    process.exit(1);
+  }
+  console.log(JSON.stringify({ suite: "code-map", status: "passed", units: stats.size }));
+} else {
+  writeFileSync(OUT, text);
+  console.log(JSON.stringify({ written: OUT, units: stats.size, files: files.length }));
+}
```

</details>

## 0469c3a — feat(dev): one code one meaning, the debugging guide, and pnpm verify (review batch 14)

التاريخ: 2026-11-29

> - error-codes guard: of the 437 codes the API document gathers, ten are
>   answered with more than one status. PLATFORM_COUPON_NOT_HELD meant two
>   things («not in your coupons», 404; «market coupons are for market
>   accounts only», 422): the second is PLATFORM_COUPON_ACCOUNT_ONLY now, same
>   message, read by no screen or test; its path had no test and has one
>   (pnpm coupon:lock), failing before, passing after. The other nine are one
>   meaning from two places, each written with why. A new one fails the guard.
> - docs/DEBUGGING.md, from tools/error-index.mjs: from the envelope a person
>   sees (code, requestId, x-request-id) to the log line, the file and the
>   test. Its two tables are read from the code — the 438 codes with status,
>   message and the files that throw them, and the suites that exercise each
>   part of the server. pnpm debug:index:check in CI. The screens never show
>   the requestId: written down as the owner's call.
> - pnpm verify: 83 fast checks in one command (types, lint, the ratchets, the
>   map and guide, every guard and unit test that needs no database), with CI's
>   non-secret defaults, saying in Arabic what failed and where to start. Its
>   first runs found ten real failures (two new tests not wired, a stale map);
>   all fixed, all pass.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 9 | 0 | — ← 153–155، — ← 623–628 |
| `docs/CODE_MAP.md` | عُدّل | 4 | 4 | 45 ← 45، 51 ← 51، 91 ← 91، 95 ← 95 |
| `docs/DEBUGGING.md` | أُضيف | 526 | 0 | — ← 1–526 |
| `docs/GUARDS_AND_RATCHETS.md` | عُدّل | 1 | 0 | — ← 122 |
| `docs/openapi.json` | عُدّل | 12 | 5 | — ← 545، 65779 ← 65780، — ← 65805، 65805 ← —، — ← 73309–73316، 73316–73317 ← 73325، 73320 ← — |
| `docs/review/batch-14-developability.md` | عُدّل | 20 | 2 | 10 ← 10، 13 ← 13، — ← 28–45 |
| `package.json` | عُدّل | 5 | 0 | — ← 181–185 |
| `phase1-backend/src/http/openapi.document.ts` | عُدّل | 1 | 1 | 21 ← 21 |
| `phase1-backend/src/services/platform-rewards.service.ts` | عُدّل | 2 | 1 | 111 ← 111–112 |
| `phase1-backend/tests/error-codes.guard.mjs` | أُضيف | 58 | 0 | — ← 1–58 |
| `phase1-backend/tests/platform-coupon-lock.unit.mjs` | أُضيف | 45 | 0 | — ← 1–45 |
| `tools/error-index.mjs` | أُضيف | 175 | 0 | — ← 1–175 |
| `tools/verify.mjs` | أُضيف | 93 | 0 | — ← 1–93 |

هذا الكومِت غيّر ٩٦٤ سطراً — كلّ سطر منها: `git show 0469c3a`.

## d461679 — docs: a README in every module, generated so it cannot drift (review batch 14)

التاريخ: 2026-11-29

> tools/module-readmes.mjs writes README.md into each of the 17 modules: what
> it is for, its routes (read from their registrations), the tables it reads
> and writes (its Prisma calls and the tables its raw SQL names), the suites
> that exercise it and how to run one, and where a new feature goes.
> pnpm module:readmes:check in CI and in verify.
> The facts two documents state live once: the folder purposes move from the
> code map into tools/units.mjs, the tests of each part from the debugging
> guide into tools/repo-facts.mjs; both documents regenerate byte-identical.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `.github/workflows/ci.yml` | عُدّل | 3 | 0 | — ← 629–631 |
| `docs/CODE_MAP.md` | عُدّل | 1 | 1 | 95 ← 95 |
| `docs/review/batch-14-developability.md` | عُدّل | 7 | 1 | 8 ← 8، — ← 46–51 |
| `package.json` | عُدّل | 2 | 0 | — ← 183–184 |
| `phase1-backend/src/modules/market-account/README.md` | أُضيف | 41 | 0 | — ← 1–41 |
| `phase1-backend/src/modules/market-campaigns/README.md` | أُضيف | 40 | 0 | — ← 1–40 |
| `phase1-backend/src/modules/market-cart/README.md` | أُضيف | 37 | 0 | — ← 1–37 |
| `phase1-backend/src/modules/market-catalog/README.md` | أُضيف | 37 | 0 | — ← 1–37 |
| `phase1-backend/src/modules/market-geo/README.md` | أُضيف | 27 | 0 | — ← 1–27 |
| `phase1-backend/src/modules/market-help/README.md` | أُضيف | 53 | 0 | — ← 1–53 |
| `phase1-backend/src/modules/market-home/README.md` | أُضيف | 51 | 0 | — ← 1–51 |
| `phase1-backend/src/modules/market-orders/README.md` | أُضيف | 36 | 0 | — ← 1–36 |
| `phase1-backend/src/modules/market-partner/README.md` | أُضيف | 32 | 0 | — ← 1–32 |
| `phase1-backend/src/modules/market-payments/README.md` | أُضيف | 30 | 0 | — ← 1–30 |
| `phase1-backend/src/modules/market-reels/README.md` | أُضيف | 39 | 0 | — ← 1–39 |
| `phase1-backend/src/modules/market-rewards/README.md` | أُضيف | 37 | 0 | — ← 1–37 |
| `phase1-backend/src/modules/market-stores/README.md` | أُضيف | 45 | 0 | — ← 1–45 |
| `phase1-backend/src/modules/market-support/README.md` | أُضيف | 47 | 0 | — ← 1–47 |
| `phase1-backend/src/modules/market-visual/README.md` | أُضيف | 30 | 0 | — ← 1–30 |
| `phase1-backend/src/modules/market-wheel/README.md` | أُضيف | 41 | 0 | — ← 1–41 |
| `phase1-backend/src/modules/platform-modules/README.md` | أُضيف | 27 | 0 | — ← 1–27 |
| `tools/code-map.mjs` | عُدّل | 1 | 72 | — ← 14، 17–88 ← — |
| `tools/error-index.mjs` | عُدّل | 2 | 47 | — ← 14، 17 ← —، 49–94 ← 49 |
| `tools/module-readmes.mjs` | أُضيف | 116 | 0 | — ← 1–116 |
| `tools/repo-facts.mjs` | أُضيف | 61 | 0 | — ← 1–61 |
| `tools/units.mjs` | أُضيف | 75 | 0 | — ← 1–75 |
| `tools/verify.mjs` | عُدّل | 5 | 0 | — ← 25–29 |

هذا الكومِت غيّر ١٬٠٤٤ سطراً — كلّ سطر منها: `git show d461679`.

## b4940d4 — chore: 250 exports the unused-code detector could not see, and comments that drifted (review batch 14)

التاريخ: 2026-11-29

> A comment called validateQuery «a dead export» while the detector reported
> none: it counted every dynamic import() as using all of a file's exports,
> and the tests write `const { a } = await import(...)` everywhere. It now
> reads the destructured names, and 250 exports came into view.
> 211 were used only in their own file (export dropped); 53 were re-exported
> by barrels to no importer (dropped from the lists); 18 had no use at all and
> are deleted — the three validation middlewares (every route uses
> parseOrThrow), the catalog's restoreProduct and restoreCategory (restore goes
> through soft-delete), resolveSettings, trafficBetween, notificationEligibility,
> types and constants. Five lists read only to derive their type are that type
> now, the same union. STOREFRONT_FIELDS is kept, with why: it is the table
> storefront-config.guard reads. password-mirror read `export` as text too.
> Twelve comments cited `file.ts:NN` lines that formatting and splitting had
> moved; each now names what it pointed at. No comment names a missing file.
> Types, lint (no new warning), every guard and pnpm verify pass; the API
> document is unchanged.

| الملفّ | التغيير | أُضيف | حُذف | الأسطر (قبل ← بعد) |
|---|---|---|---|---|
| `client/src/lib/order-export.ts` | عُدّل | 1 | 1 | 9 ← 9 |
| `client/src/lib/password-strength.ts` | عُدّل | 4 | 4 | 37 ← 37، 40 ← 40، 46 ← 46، 290 ← 290 |
| `docs/CODE_MAP.md` | عُدّل | 12 | 12 | 32 ← 32، 37–38 ← 37–38، 43 ← 43، 45 ← 45، 51–52 ← 51–52، 57–60 ← 57–60، 95 ← 95 |
| `docs/review/batch-14-developability.md` | عُدّل | 17 | 2 | 11–12 ← 11–12، — ← 52–66 |
| `phase1-backend/src/auth/keys.ts` | عُدّل | 2 | 2 | 51 ← 51، 77 ← 77 |
| `phase1-backend/src/auth/password-policy.ts` | عُدّل | 1 | 1 | 56 ← 56 |
| `phase1-backend/src/auth/platform-permissions.ts` | عُدّل | 4 | 4 | 34 ← 34، 41 ← 41، 107 ← 107، 120 ← 120 |
| `phase1-backend/src/auth/staff-permissions.ts` | عُدّل | 1 | 1 | 98 ← 98 |
| `phase1-backend/src/auth/totp.ts` | عُدّل | 3 | 3 | 24 ← 24، 33 ← 33، 103 ← 103 |
| `phase1-backend/src/backup/backup-envelope.ts` | عُدّل | 1 | 5 | 112 ← 112، 291–294 ← — |
| `phase1-backend/src/backup/backup-storage.ts` | عُدّل | 6 | 8 | 82 ← 82، 84 ← 84، 124–126 ← 124، 187 ← 185، 235 ← 233، 298 ← 296 |
| `phase1-backend/src/config/environment-report.ts` | عُدّل | 5 | 5 | 34 ← 34، 46 ← 46، 278 ← 278، 286 ← 286، 395 ← 395 |
| `phase1-backend/src/demo/demo-mode.ts` | عُدّل | 4 | 4 | 65 ← 65، 89 ← 89، 92 ← 92، 117 ← 117 |
| `phase1-backend/src/events/domain-events.ts` | عُدّل | 3 | 3 | 22 ← 22، 57–58 ← 57–58 |
| `phase1-backend/src/http/client-ip.ts` | عُدّل | 1 | 1 | 16 ← 16 |
| `phase1-backend/src/http/routes/platform-staff.ts` | عُدّل | 1 | 1 | 4 ← 4 |
| `phase1-backend/src/http/routes/platform.ts` | عُدّل | 56 | 74 | 103 ← 103، 241–249 ← 241–247، 321–329 ← 319–325، 386–393 ← 382–387، 404–408 ← 398–400، 427–434 ← 419–424، 552–559 ← 542–547، 569–577 ← 557–563، 585–593 ← 571–577، 601–608 ← 585–590 |
| `phase1-backend/src/http/schemas/marketing.schema.ts` | عُدّل | 1 | 1 | 45 ← 45 |
| `phase1-backend/src/http/schemas/search.schema.ts` | عُدّل | 2 | 2 | 17–18 ← 17–18 |
| `phase1-backend/src/http/schemas/storefront-config.schema.ts` | عُدّل | 1 | 3 | 88–89 ← —، 102 ← 100 |
| `phase1-backend/src/http/schemas/storefront.schema.ts` | عُدّل | 2 | 1 | 108 ← 108–109 |
| `phase1-backend/src/http/security-headers.ts` | عُدّل | 2 | 2 | 107 ← 107، 272 ← 272 |
| `phase1-backend/src/http/shared.ts` | عُدّل | 5 | 7 | 22 ← —، 41 ← 40، 257 ← 256، 287–290 ← 286–288 |
| `phase1-backend/src/http/validate.ts` | عُدّل | 2 | 46 | 24 ← —، 28 ← 27، 46 ← 45، 82–124 ← — |
| `phase1-backend/src/jobs/outbox-signal.ts` | عُدّل | 1 | 1 | 39 ← 39 |
| `phase1-backend/src/jobs/scheduler.ts` | عُدّل | 1 | 1 | 59 ← 59 |
| `phase1-backend/src/logging/context.ts` | عُدّل | 1 | 1 | 22 ← 22 |
| `phase1-backend/src/logging/logger.ts` | عُدّل | 3 | 3 | 32 ← 32، 83 ← 83، 144 ← 144 |
| `phase1-backend/src/logging/redact.ts` | عُدّل | 1 | 1 | 50 ← 50 |
| `phase1-backend/src/modules/market-account/otp.service.ts` | عُدّل | 4 | 4 | 27 ← 27، 29 ← 29، 32 ← 32، 34 ← 34 |
| `phase1-backend/src/modules/market-catalog/categories.service.ts` | عُدّل | 1 | 1 | 9 ← 9 |
| `phase1-backend/src/modules/market-help/help.service.ts` | عُدّل | 2 | 2 | 20 ← 20، 29 ← 29 |
| `phase1-backend/src/modules/market-payments/providers.ts` | عُدّل | 5 | 5 | 20–21 ← 20–21، 28 ← 28، 41–42 ← 41–42 |
| `phase1-backend/src/modules/market-stores/market-score.ts` | عُدّل | 3 | 3 | 24 ← 24، 52 ← 52، 62 ← 62 |
| `phase1-backend/src/modules/market-stores/presentation.ts` | عُدّل | 7 | 7 | 8–9 ← 8–9، 89 ← 89، 111 ← 111، 150–151 ← 150–151، 157 ← 157 |
| `phase1-backend/src/modules/market-wheel/wheel.service.ts` | عُدّل | 1 | 1 | 18 ← 18 |
| `phase1-backend/src/modules/market-wheel/wheel/play.ts` | عُدّل | 1 | 1 | 17 ← 17 |
| `phase1-backend/src/notifications/abandoned-cart-scanner.ts` | عُدّل | 1 | 1 | 49 ← 49 |
| `phase1-backend/src/notifications/merchant-digest-scanner.ts` | عُدّل | 1 | 1 | 54 ← 54 |
| `phase1-backend/src/notifications/notification-outbox.service.ts` | عُدّل | 6 | 12 | 14 ← 14، 22–27 ← —، 51 ← 45، 55 ← 49، 63 ← 57، 72 ← 66، 311 ← 305 |
| `phase1-backend/src/notifications/notification-provider.ts` | عُدّل | 3 | 3 | 41 ← 41، 87 ← 87، 238 ← 238 |
| `phase1-backend/src/notifications/outbox-worker.ts` | عُدّل | 0 | 3 | 15 ← —، 20 ← —، 22 ← — |
| `phase1-backend/src/notifications/outbox/batch.ts` | عُدّل | 1 | 1 | 45 ← 45 |
| `phase1-backend/src/notifications/outbox/loop.ts` | عُدّل | 2 | 2 | 18 ← 18، 35 ← 35 |
| `phase1-backend/src/notifications/restock-scanner.ts` | عُدّل | 1 | 1 | 41 ← 41 |
| `phase1-backend/src/notifications/trial-expiry-scanner.ts` | عُدّل | 3 | 3 | 49 ← 49، 150 ← 150، 152 ← 152 |
| `phase1-backend/src/services/analytics.service.ts` | عُدّل | 1 | 1 | 23 ← 23 |
| `phase1-backend/src/services/availability.service.ts` | عُدّل | 1 | 28 | 36 ← —، 38–42 ← —، 48–56 ← —، 58 ← —، 64–69 ← 48، 75 ← —، 84–88 ← — |
| `phase1-backend/src/services/availability/catalogue.ts` | عُدّل | 1 | 1 | 19 ← 19 |
| `phase1-backend/src/services/availability/overrides.ts` | عُدّل | 1 | 1 | 20 ← 20 |
| `phase1-backend/src/services/availability/resolve.ts` | عُدّل | 2 | 2 | 44 ← 44، 57 ← 57 |
| `phase1-backend/src/services/availability/states.ts` | عُدّل | 15 | 20 | 36 ← 36، 51–53 ← 51، 60–75 ← 58–70 |
| `phase1-backend/src/services/availability/store-status.ts` | عُدّل | 3 | 3 | 22 ← 22، 35 ← 35، 213 ← 213 |
| `phase1-backend/src/services/config.service.ts` | عُدّل | 12 | 22 | 47–49 ← 47–49، 51 ← 51، 171 ← 171، 173–174 ← 173–174، 182 ← 182، 196 ← 196، 200 ← 200، 259 ← 259، 404–413 ← —، 460 ← 450 |
| `phase1-backend/src/services/coupon.service.ts` | عُدّل | 2 | 2 | 32 ← 32، 53 ← 53 |
| `phase1-backend/src/services/csv.ts` | عُدّل | 1 | 1 | 94 ← 94 |
| `phase1-backend/src/services/entitlement.service.ts` | عُدّل | 2 | 7 | 12–17 ← 12–13، 24 ← — |
| `phase1-backend/src/services/entitlement/plans.ts` | عُدّل | 1 | 1 | 39 ← 39 |
| `phase1-backend/src/services/feature-flags.service.ts` | عُدّل | 3 | 10 | 24–33 ← 24–26 |
| `phase1-backend/src/services/finance.service.ts` | عُدّل | 0 | 1 | 19 ← — |
| `phase1-backend/src/services/finance/ledger.ts` | عُدّل | 1 | 1 | 80 ← 80 |
| `phase1-backend/src/services/finance/settlements.ts` | عُدّل | 1 | 1 | 99 ← 99 |
| `phase1-backend/src/services/governorates.ts` | عُدّل | 1 | 1 | 40 ← 40 |
| `phase1-backend/src/services/image-variants.service.ts` | عُدّل | 2 | 2 | 95 ← 95، 113 ← 113 |
| `phase1-backend/src/services/incidents.service.ts` | عُدّل | 10 | 10 | 29–33 ← 29–33، 39 ← 39، 44–45 ← 44–45، 125 ← 125، 150 ← 150 |
| `phase1-backend/src/services/loyalty.service.ts` | عُدّل | 8 | 12 | 81 ← 81، 83 ← 83، 102–106 ← 102، 123 ← 119، 131 ← 127، 177 ← 173، 289 ← 285، 413 ← 409 |
| `phase1-backend/src/services/maintenance.service.ts` | عُدّل | 15 | 29 | 37–47 ← 37–40، 49 ← 42، 51 ← 44، 54–61 ← 47، 64 ← 50، 116 ← 102، 230 ← 216، 240 ← 226، 266 ← 252، 269 ← 255، 408 ← 394، 656 ← 642 |
| `phase1-backend/src/services/merchant-wallet.service.ts` | عُدّل | 1 | 1 | 31 ← 31 |
| `phase1-backend/src/services/order-lifecycle.service.ts` | عُدّل | 1 | 1 | 42 ← 42 |
| `phase1-backend/src/services/order-tracking.service.ts` | عُدّل | 2 | 2 | 44 ← 44، 52 ← 52 |
| `phase1-backend/src/services/password-reset.service.ts` | عُدّل | 0 | 7 | 77 ← —، 81–82 ← —، 84 ← —، 87 ← —، 89 ← —، 91 ← — |
| `phase1-backend/src/services/password-reset/consume.ts` | عُدّل | 1 | 1 | 20 ← 20 |
| `phase1-backend/src/services/password-reset/request.ts` | عُدّل | 1 | 1 | 138 ← 138 |
| `phase1-backend/src/services/password-reset/tokens.ts` | عُدّل | 0 | 3 | 100–102 ← — |
| `phase1-backend/src/services/platform-contact.service.ts` | عُدّل | 6 | 6 | 35–36 ← 35–36، 38 ← 38، 56 ← 56، 63 ← 63، 143 ← 143 |
| `phase1-backend/src/services/platform-health.service.ts` | عُدّل | 3 | 4 | 67–68 ← 67، 87 ← 86، 167 ← 166 |
| `phase1-backend/src/services/platform-overview.service.ts` | عُدّل | 1 | 1 | 27 ← 27 |
| `phase1-backend/src/services/product-catalog.service.ts` | عُدّل | 4 | 16 | 24 ← 24، 230 ← 230، 340–343 ← —، 347 ← 343–344، 737–745 ← — |
| `phase1-backend/src/services/product-image-storage.service.ts` | عُدّل | 1 | 9 | 8–10 ← —، 38–43 ← 35 |
| `phase1-backend/src/services/registration.service.ts` | عُدّل | 1 | 1 | 32 ← 32 |
| `phase1-backend/src/services/reservation-expiry-job.ts` | عُدّل | 1 | 1 | 74 ← 74 |
| `phase1-backend/src/services/retention-job.ts` | عُدّل | 1 | 1 | 44 ← 44 |
| `phase1-backend/src/services/retention.ts` | عُدّل | 0 | 2 | 45–46 ← — |
| `phase1-backend/src/services/search/index.ts` | عُدّل | 3 | 14 | 39–43 ← 39، 45–53 ← 41–42 |
| `phase1-backend/src/services/search/search.types.ts` | عُدّل | 2 | 2 | 90 ← 90، 115 ← 115 |
| `phase1-backend/src/services/soft-delete/constants.ts` | عُدّل | 20 | 24 | 55–63 ← 55–61، 65–75 ← 63–73، 77–80 ← 75–76 |
| `phase1-backend/src/services/soft-delete/purge-job.ts` | عُدّل | 1 | 1 | 40 ← 40 |
| `phase1-backend/src/services/soft-delete/soft-delete.service.ts` | عُدّل | 7 | 7 | 41 ← 41، 63 ← 63، 1000 ← 1000، 1027 ← 1027، 1041 ← 1041، 1048 ← 1048، 1105 ← 1105 |
| `phase1-backend/src/services/stock-forecast.service.ts` | عُدّل | 1 | 1 | 32 ← 32 |
| `phase1-backend/src/services/storage/reels.ts` | عُدّل | 1 | 6 | 16–20 ← —، 26 ← 21 |
| `phase1-backend/src/services/store-banner.service.ts` | عُدّل | 1 | 1 | 62 ← 62 |
| `phase1-backend/src/services/store-bootstrap.service.ts` | عُدّل | 0 | 11 | 55–65 ← — |
| `phase1-backend/src/services/store-traffic.service.ts` | عُدّل | 2 | 17 | 151 ← 151، 176–191 ← 176 |
| `phase1-backend/src/services/store-verification.service.ts` | عُدّل | 2 | 2 | 42 ← 42، 54 ← 54 |
| `phase1-backend/src/services/storefront-config.service.ts` | عُدّل | 6 | 6 | 87 ← 87، 128 ← 128، 140 ← 140، 165 ← 165، 176 ← 176، 409 ← 409 |
| `phase1-backend/src/services/storefront.service.ts` | عُدّل | 1 | 9 | 25 ← —، 34–41 ← 33 |
| `phase1-backend/src/services/storefront/cart.ts` | عُدّل | 2 | 2 | 526 ← 526، 528 ← 528 |
| `phase1-backend/src/services/storefront/checkout.ts` | عُدّل | 3 | 3 | 49 ← 49، 141 ← 141، 183 ← 183 |
| `phase1-backend/tests/password-mirror.guard.mjs` | عُدّل | 1 | 1 | 81 ← 81 |
| `server/graceful-shutdown.ts` | عُدّل | 1 | 1 | 56 ← 56 |
| `tools/duplicate-baseline.json` | عُدّل | 5 | 6 | 4–6 ← 4–6، 68 ← 68، 104 ← —، 123 ← 122 |
| `tools/shape-baseline.json` | عُدّل | 9 | 9 | 9 ← 9، 141 ← 141، 231 ← 231، 731 ← 731، 806 ← 806، 811 ← 811، 931 ← 931، 1015 ← 1015، 2191 ← 2191 |
| `tools/unused-code.mjs` | عُدّل | 28 | 1 | — ← 72–93، 136 ← 158، — ← 226–230 |

هذا الكومِت غيّر ٩٧٧ سطراً — كلّ سطر منها: `git show b4940d4`.

