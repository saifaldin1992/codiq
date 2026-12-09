/**
 * ق-285 — quick confirmations are toasts; errors are not.
 *
 *   1. Only lib/notify.ts (and the Toaster itself) talks to sonner, so every toast in the
 *      app is a confirmation that went through `notifyDone` / `copyAndNotify`.
 *   2. No `toast.error` / `toast.warning` anywhere: an error stays inline beside the
 *      field that caused it, because it has to be read and fixed.
 *   3. Only lib/notify.ts touches the clipboard, so every «نُسخ…» is the same toast and a
 *      refused clipboard is handled once.
 *
 * Run: pnpm notify:guard
 */
import { clientCodeMatches } from "./helpers/client-source.mjs";

const OWNERS = new Set(["lib/notify.ts", "components/ui/sonner.tsx"]);
const outside = (hits) => hits.filter((hit) => !OWNERS.has(hit.split(":")[0]));

const failures = [
  ...outside(clientCodeMatches(/from\s+"sonner"/)).map((hit) => `imports sonner — ${hit}`),
  ...clientCodeMatches(/\btoast\.(error|warning)\s*\(/).map((hit) => `an error toast — ${hit}`),
  ...outside(clientCodeMatches(/navigator\.clipboard/)).map(
    (hit) => `copies without copyAndNotify — ${hit}`
  ),
];

if (failures.length) {
  console.error("ق-285 — confirmations go through lib/notify.ts, errors stay inline:\n");
  for (const failure of failures) console.error(`  ✗ ${failure}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "notify", status: "passed" }));
