/**
 * ق-166 — the merchant's loyalty screen is reachable.
 *
 * This guard used to compare the screen's four bounds with the server's: the screen had copied
 * the award cap as 100 when it is 1000, and nothing would have failed. Since ق-364 the screen
 * imports the server's own bounds (shared/loyalty/bounds.ts, held by `pnpm shared:rules`), so
 * there is no copy left to compare. What stays is the other half: CD-5 shipped the programme
 * with no way to open its screen, so the navigation entry and the mounted card are asserted.
 *
 * Run: pnpm loyalty:mirror
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repoRoot = new URL("../../", import.meta.url);
const read = (file) => readFileSync(fileURLToPath(new URL(file, repoRoot)), "utf8");

const navigation =
  read("client/src/config/navigation.ts") + read("client/src/config/merchant-settings-nav.ts");
// The merchant screens are mounted from the screen registry, not from MerchantDashboard.tsx itself.
const dashboard = read("client/src/dashboard/merchant-screens.tsx");
assert.ok(
  navigation.includes("/merchant/dashboard/settings/loyalty"),
  "the loyalty screen must have a navigation entry — CD-5 shipped everything except one"
);
assert.ok(dashboard.includes("LoyaltySettingsCard"), "…and the dashboard must actually mount it");

console.log(
  JSON.stringify(
    {
      suite: "loyalty-mirror",
      status: "passed",
      summary: {
        reachable: "/merchant/dashboard/settings/loyalty",
        guarantee: "a merchant can open the loyalty screen",
      },
    },
    null,
    2
  )
);
