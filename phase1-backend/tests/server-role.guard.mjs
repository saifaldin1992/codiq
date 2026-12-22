/**
 * ق-402 — a test that opens the built server opens it as a deployed one runs: signed in as
 * `codiq_app`, not as the database's owner. The address comes from one place,
 * `helpers/web-server.mjs` (`startWebServer`, or `serverDatabaseEnv` for a suite that starts the
 * process its own way), so a permission the server lacks fails in a browser suite and not after a
 * deploy.
 *
 *   1. a test file that names `dist/index.js` in a process it starts takes its address from there;
 *   2. every CI job with a test database holds the role's password, without which the helper falls
 *      back to the owner's address, and a server the job itself starts is on `deploy:database-url`.
 *
 * Run: pnpm server-role:guard
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TESTS = fileURLToPath(new URL(".", import.meta.url));
const WORKFLOW = path.join(TESTS, "../../.github/workflows/ci.yml");
const STARTS = /\bspawn(?:Sync)?\([^;]*?["']dist\/index\.js["'][^;]*?\);/g;

/** Why a test file's text opens the server on another address, or null. */
function wrongAddress(text) {
  const own = [...text.matchAll(STARTS)].filter(([call]) => !call.includes("serverDatabaseEnv("));
  return own.length ? "starts dist/index.js without startWebServer or serverDatabaseEnv" : null;
}

/** Why a CI job's text runs the suites' servers on the owner's address, or null. */
function wrongJob(text) {
  if (!/^ {6}CODIQ_TEST_DATABASE_URL:/m.test(text)) return null;
  if (!/^ {6}CODIQ_APP_DB_PASSWORD: \S/m.test(text)) return "has no CODIQ_APP_DB_PASSWORD";
  const started = /^.*\bnode dist\/index\.js/m.test(text);
  if (started && !text.includes("CODIQ_POSTGRES_URL=$(pnpm -s deploy:database-url)"))
    return "starts dist/index.js on another address than deploy:database-url";
  return null;
}

/** Each job of the workflow, by name: from its two-space key to the next one. */
function jobs(yaml) {
  const body = yaml.slice(yaml.indexOf("\njobs:\n") + 7);
  return body
    .split(/^(?= {2}[a-z][a-z-]*:$)/m)
    .filter((text) => /^ {2}[a-z]/.test(text))
    .map((text) => [text.slice(2, text.indexOf(":")), text]);
}

function selfTest() {
  const bare = 'const web = spawn("node", ["dist/index.js"], { env: { DATABASE_URL: dbUrl } });';
  if (!wrongAddress(bare)) throw new Error("self-test: a server on the suite's own URL is refused");
  if (wrongAddress(bare.replace("DATABASE_URL: dbUrl", "...serverDatabaseEnv(dbUrl)")))
    throw new Error("self-test: the helper's address is accepted");
  const job =
    "  b:\n    env:\n      CODIQ_TEST_DATABASE_URL: x\n    steps:\n      - run: pnpm test\n";
  if (!wrongJob(job)) throw new Error("self-test: a job without the role's password is refused");
}

selfTest();
const found = readdirSync(TESTS)
  .filter((name) => /\.(mjs|ts)$/.test(name) && name !== path.basename(import.meta.url))
  .map((name) => [name, wrongAddress(readFileSync(path.join(TESTS, name), "utf8"))])
  .concat(jobs(readFileSync(WORKFLOW, "utf8")).map(([name, text]) => [name, wrongJob(text)]))
  .filter(([, why]) => why)
  .map(([name, why]) => `${name}: ${why}`);
if (found.length) {
  console.error(`the tests' server signs in as codiq_app:\n${found.join("\n")}`);
  process.exit(1);
}
console.log(JSON.stringify({ suite: "server-role", status: "passed" }));
