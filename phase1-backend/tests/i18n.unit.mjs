/**
 * Phase 22 — t(): a key gives its catalog message; `{name}` is filled from params, and a
 * placeholder with no value stays visible rather than turning into «undefined».
 */
import assert from "node:assert/strict";

const { t } = await import("../../client/src/i18n/index.ts");
const { ar } = await import("../../client/src/i18n/ar.ts");

assert.equal(t("common.cancel"), "إلغاء");
assert.equal(t("menu.open"), ar["menu.open"]);
// every message is non-empty text
for (const [key, message] of Object.entries(ar)) assert.ok(message.trim(), `${key} is empty`);

// params: no catalog message has any yet, so the test swaps one for a message that does
ar["common.confirm"] = "حذف {name} من {count} متجر؟";
assert.equal(t("common.confirm", { name: "سلّة", count: 3 }), "حذف سلّة من 3 متجر؟");
assert.equal(t("common.confirm", { name: "سلّة" }), "حذف سلّة من {count} متجر؟");

console.log(JSON.stringify({ suite: "i18n", status: "passed" }));
