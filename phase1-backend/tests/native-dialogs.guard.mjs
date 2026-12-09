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
import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const CLIENT_SRC = fileURLToPath(new URL("../../client/src", import.meta.url));
const NATIVE = /\bwindow\.(confirm|alert|prompt)\s*\(/;

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(tsx|ts)$/.test(entry)) out.push(full);
  }
  return out;
}

const found = [];
for (const file of walk(CLIENT_SRC)) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const code = line.replace(/\/\/.*$/, "");
    if (/^\s*\*/.test(code)) return;
    if (NATIVE.test(code))
      found.push(`${path.relative(CLIENT_SRC, file)}:${index + 1}: ${line.trim()}`);
  });
}

if (found.length) {
  console.error("Native dialogs in the client — ask with askConfirm() instead:\n");
  for (const hit of found) console.error(`  ✗ ${hit}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "native-dialogs", status: "passed" }));
