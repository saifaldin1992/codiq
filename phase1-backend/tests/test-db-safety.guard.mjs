/**
 * ق-350 — a test that reaches a database proves first that the database is a test one. The check
 * (helpers/test-database-guard.ts) refuses a URL without «test», «development» or «phase» in it,
 * and one on the production host. 150 suites ran it; four reached the database through the app's
 * own client without it, and one of them deletes the login rate-limit rows: run by mistake in a
 * shell holding the production URL, it would have lifted the brute-force ceiling there.
 *
 * A file reaches a database when it imports the app's Prisma client, builds its own, or opens
 * a driver. It is safe when it calls assertSafeTestDatabaseUrl, imports a helper that does, or
 * points DATABASE_URL at a placeholder it never connects to.
 *
 * Run: pnpm test-db-safety:guard
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TESTS = fileURLToPath(new URL(".", import.meta.url));
const REACHES_DB = /src\/db\/prisma(\.ts)?["']|new PrismaClient\(|from ["'](postgres|pg)["']/;
const CHECKS = /assertSafeTestDatabaseUrl\(/;
const PLACEHOLDER = /DATABASE_URL \?\?= "postgresql:\/\/unused@/;

/** Files allowed to reach a database without the check, and why. */
const EXEMPT = {
  "neon-connection.test.ts": "a manual probe of the production secrets; no script or CI runs it",
  "development-database-connection.test.ts": "a manual probe of the development database",
  "product-image-storage.secret.test.ts": "a manual probe of the storage secrets",
};

/** The helpers that run the check, and every helper that imports one of them. */
function guardedHelpers() {
  const dir = path.join(TESTS, "helpers");
  const files = readdirSync(dir).filter((name) => /\.(mjs|ts)$/.test(name));
  const text = Object.fromEntries(
    files.map((name) => [name, readFileSync(path.join(dir, name), "utf8")])
  );
  const guarded = new Set(files.filter((name) => CHECKS.test(text[name])));
  for (let grew = true; grew;) {
    grew = false;
    for (const name of files) {
      if (guarded.has(name)) continue;
      if ([...guarded].some((other) => text[name].includes(stem(other)))) {
        guarded.add(name);
        grew = true;
      }
    }
  }
  return guarded;
}

function stem(name) {
  return `/${name.replace(/\.(mjs|ts)$/, "")}`;
}

/** Why a test file's text is unsafe, or null. */
export function unsafe(text, helpers) {
  if (!REACHES_DB.test(text)) return null;
  if (CHECKS.test(text) || PLACEHOLDER.test(text)) return null;
  if ([...helpers].some((name) => text.includes(`helpers${stem(name)}`))) return null;
  return "reaches a database without assertSafeTestDatabaseUrl";
}

function selfTest(helpers) {
  const raw = 'const { prisma } = await import("../src/db/prisma.ts");';
  if (!unsafe(raw, helpers)) throw new Error("self-test: a bare prisma import must be refused");
  const checked = `const url = assertSafeTestDatabaseUrl(process.env.X);\n${raw}`;
  if (unsafe(checked, helpers)) throw new Error("self-test: a checked import is safe");
  const helped = `import { startServer } from "./helpers/web-server.mjs";\n${raw}`;
  if (helpers.has("web-server.mjs") && unsafe(helped, helpers))
    throw new Error("self-test: a guarded helper makes the file safe");
  if (unsafe('import assert from "node:assert";', helpers))
    throw new Error("self-test: a file without a database is safe");
}

const helpers = guardedHelpers();
selfTest(helpers);
const found = readdirSync(TESTS)
  .filter((name) => /\.(mjs|ts)$/.test(name) && !(name in EXEMPT))
  .map((name) => [name, unsafe(readFileSync(path.join(TESTS, name), "utf8"), helpers)])
  .filter(([, why]) => why)
  .map(([name, why]) => `${name}: ${why}`);
if (found.length) {
  console.error(`tests must prove their database is a test one:\n${found.join("\n")}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "test-db-safety", status: "passed", helpers: helpers.size }));
