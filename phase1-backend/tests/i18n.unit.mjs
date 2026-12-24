/**
 * Phase 22 — t(): a key gives its catalog message; `{name}` is filled from params, and a
 * placeholder with no value stays visible rather than turning into «undefined». G-10 — a surface's
 * words are there once its for-*.ts has loaded, and only then.
 */
import assert from "node:assert/strict";

const { addWords, hasWords, t } = await import("../../client/src/i18n/index.ts");
const { ar } = await import("../../client/src/i18n/ar.ts");

assert.equal(t("common.cancel"), "إلغاء");
// the menu's words belong to the dashboards: a word nobody brought shows its key, never a crash
assert.equal(hasWords("menu.open"), false);
assert.equal(t("menu.open"), "menu.open");
await import("../../client/src/i18n/for-dashboard.ts");
assert.equal(hasWords("menu.open"), true);
assert.equal(t("menu.open"), ar["menu.open"]);
assert.equal(hasWords("menu.nothing"), false);
// every message is non-empty text
for (const [key, message] of Object.entries(ar)) assert.ok(message.trim(), `${key} is empty`);

// params: no catalog message has any yet, so the test swaps one for a message that does
addWords({ "common.confirm": "حذف {name} من {count} متجر؟" });
assert.equal(t("common.confirm", { name: "سلّة", count: 3 }), "حذف سلّة من 3 متجر؟");
assert.equal(t("common.confirm", { name: "سلّة" }), "حذف سلّة من {count} متجر؟");

// ق-487: a signed-in device is named by its browser and system, never by the browser's raw line
const { deviceName } = await import("../../client/src/lib/device-name.ts");
const engine = "AppleWebKit/537.36 (KHTML, like Gecko)";
const DEVICES = [
  [
    `Mozilla/5.0 (Linux; Android 14) ${engine} Chrome/131.0 Mobile Safari/537.36`,
    "كروم على أندرويد",
  ],
  [
    `Mozilla/5.0 (Windows NT 10.0) ${engine} Chrome/131.0 Safari/537.36 Edg/131.0`,
    "إيدج على ويندوز",
  ],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) Version/18.1 Safari/604.1", "سفاري على آيفون"],
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1) CriOS/131.0 Safari/604.1", "كروم على آيفون"],
  [
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/18.1 Safari/605.1",
    "سفاري على ماك أو آيباد",
  ],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Firefox/133.0", "فايرفوكس على لينكس"],
  ["curl/8.5.0", "جهاز غير معروف"],
  [null, "جهاز غير معروف"],
];
for (const [agent, name] of DEVICES) assert.equal(deviceName(agent), name);

console.log(JSON.stringify({ suite: "i18n", status: "passed" }));
