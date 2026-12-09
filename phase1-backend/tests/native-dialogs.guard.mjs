/**
 * المرحلة 21-هـ (ق-28) — no native confirm/alert/prompt in the client.
 *
 * `window.confirm` cannot be styled, cannot state a consequence in the app's
 * own words, takes focus away from the page's tab order, and on some phones
 * is suppressed after the second time. The client asks through
 * `askConfirm()` (components/ui/confirm-dialog.tsx), one dialog mounted once
 * in App. Comments may still name the old call; code may not.
 *
 * Run: pnpm dialogs:guard
 */
import { clientCodeMatches } from "./helpers/client-source.mjs";

const NATIVE = /\bwindow\.(confirm|alert|prompt)\s*\(/;

const found = clientCodeMatches(NATIVE);

if (found.length) {
  console.error("Native dialogs in the client — ask with askConfirm() instead:\n");
  for (const hit of found) console.error(`  ✗ ${hit}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "native-dialogs", status: "passed" }));
