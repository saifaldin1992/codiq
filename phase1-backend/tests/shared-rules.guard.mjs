/**
 * ق-364 — a rule both programs enforce is written once, in `shared/`.
 *
 * Eight rules lived twice, a copy in the server and a copy in the client: the password policy,
 * the order state machine, the loyalty bounds, the governorates, the platform permission codes,
 * the plan switches, the store-link pattern and the platform's contact defaults. Three copies
 * were compared by a mirror guard, two by a test, and two by nothing at all. A mirror can only
 * report drift after it happened; one definition cannot drift. Each lives in `shared/` now, and
 * both programs import it.
 *
 * For each rule: the module exports what it must; every file named imports it; and the rule's
 * fingerprint (a line only a copy of it would contain) appears nowhere in the client or the
 * server outside the module. A copy written back, in any file, fails here.
 *
 * Run: pnpm shared:rules
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
/** The API document, generated from the server: it may quote a rule. */
const GENERATED = "phase1-backend/src/http/openapi.document.ts";
const read = (file) => readFileSync(path.join(ROOT, file), "utf8");

const RULES = [
  {
    rule: "the password policy",
    module: "shared/auth/password-rules.ts",
    exports: ["PASSWORD_MIN_LENGTH", "PASSWORD_MAX_LENGTH", "isGuessablePassword"],
    users: ["phase1-backend/src/auth/password-policy.ts", "client/src/lib/password-strength.ts"],
    fingerprint: /(?:const COMMON_PASSWORDS\b|function (?:deLeet|isSequentialRun)\()/,
  },
  {
    rule: "the order state machine",
    module: "shared/orders/transitions.ts",
    exports: ["ORDER_STATUSES", "ORDER_TRANSITIONS", "TERMINAL_ORDER_STATUSES"],
    users: [
      "phase1-backend/src/services/order-lifecycle.service.ts",
      "client/src/components/order-workspace/shared.tsx",
    ],
    fingerprint: /\bout_for_delivery:\s*\["completed"/,
  },
  {
    rule: "the loyalty bounds",
    module: "shared/loyalty/bounds.ts",
    exports: [
      "LOYALTY_EARN_PER_1000_MAX",
      "LOYALTY_POINT_VALUE_MIN",
      "LOYALTY_POINT_VALUE_MAX",
      "LOYALTY_MAX_AWARD_IQD_PER_1000",
    ],
    users: [
      "phase1-backend/src/services/loyalty.service.ts",
      "client/src/components/LoyaltySettingsCard.tsx",
    ],
    fingerprint:
      /\b(?:LOYALTY_)?(?:EARN(?:_PER_1000)?_MAX|POINT_VALUE_M(?:IN|AX)|MAX_AWARD_IQD_PER_1000)\s*=\s*\d/,
  },
  {
    rule: "the governorates",
    module: "shared/geo/governorates.ts",
    exports: ["GOVERNORATES", "GOVERNORATE_KEYS", "governorateLabel", "toGovernorateKey"],
    users: [
      "phase1-backend/src/services/governorates.ts",
      "client/src/components/DeliveryRatesManager.tsx",
    ],
    fingerprint: /\{\s*key:\s*"Baghdad",\s*ar:/,
  },
  {
    rule: "the platform permission codes",
    module: "shared/platform/permission-codes.ts",
    exports: ["PLATFORM_PERMISSION_CODES"],
    users: [
      "phase1-backend/src/auth/platform-permissions.ts",
      "client/src/config/platform-permission-labels.ts",
    ],
    fingerprint:
      /"overview\.view"[\s|,]*"registrations\.approve"[\s|,]*"merchants\.manage"[\s|,]*"plans\.manage"/,
  },
  {
    rule: "the plan switches",
    module: "shared/plans/switches.ts",
    exports: ["PLAN_SWITCH_CODES"],
    users: ["phase1-backend/src/services/entitlement/plans.ts", "client/src/lib/plan-switches.ts"],
    fingerprint: /"custom_domain",\s*"custom_roles"/,
  },
  {
    rule: "the store-link pattern",
    module: "shared/stores/slug.ts",
    exports: ["STORE_SLUG_PATTERN"],
    users: [
      "phase1-backend/src/services/store-slug.ts",
      "client/src/components/stores-manager/shared.tsx",
    ],
    fingerprint: /\[a-z0-9\]\[a-z0-9-\]\{1,48\}/,
  },
  {
    rule: "the platform's contact defaults",
    module: "shared/platform/contact.ts",
    exports: ["PLATFORM_CONTACT_DEFAULTS"],
    users: [
      "phase1-backend/src/services/platform-contact.service.ts",
      "client/src/lib/platform-contact.ts",
    ],
    fingerprint: /\bemail:\s*"",\s*phone:\s*""/,
  },
];

function walk(dir) {
  return readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const at = `${dir}/${name}`;
    if (statSync(path.join(ROOT, at)).isDirectory()) return walk(at);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts") ? [at] : [];
  });
}
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");
const sources = ["client/src", "phase1-backend/src", "server", "shared"]
  .flatMap(walk)
  .filter((file) => file !== GENERATED)
  .map((file) => ({ file, text: code(read(file)) }));
const bySource = new Map(sources.map((source) => [source.file, source.text]));

const problems = [];
for (const { rule, module, exports, users, fingerprint } of RULES) {
  const own = bySource.get(module);
  for (const { file, text } of sources)
    if (file !== module && fingerprint.test(text))
      problems.push(`${rule}: ${file} holds its own copy — import ${module} instead`);
  if (own === undefined) {
    problems.push(`${rule}: ${module} does not exist`);
    continue;
  }
  for (const name of exports)
    if (!new RegExp(`export (?:const|function|type) ${name}\\b`).test(own))
      problems.push(`${rule}: ${module} does not export ${name}`);
  const stem = module.replace(/\.ts$/, "");
  for (const user of users) {
    const text = bySource.get(user);
    if (text === undefined) problems.push(`${rule}: ${user} does not exist`);
    else if (!text.includes(stem.replace(/^shared\//, "")) || !/shared\//.test(text))
      problems.push(`${rule}: ${user} does not import ${module}`);
  }
  if (!fingerprint.test(own)) problems.push(`${rule}: ${module} lost its own definition`);
}

if (problems.length) {
  console.error(`ق-364: a rule both programs enforce is written once, in shared/:\n`);
  for (const problem of problems) console.error(`  ✗ ${problem}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "shared-rules", status: "passed", rules: RULES.length }));
