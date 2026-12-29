/**
 * ق-577 — a fault of the built platform names the file and the line it was written at: in the
 * server, in the process that runs the jobs, and in a visitor's browser. The real build is started
 * as its image starts it, with a stand-in for Sentry beside it.
 *
 * Run: pnpm fault-report:test
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { killTree } from "./helpers/child-process.mjs";
import { placeOf, sentryReceiver } from "./helpers/sentry-receiver.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const { dbUrl, prisma } = await testDatabase();
const receiver = await sentryReceiver();
/** What the image gives Node: the maps are read because of it, here as there. */
const [, options] = /NODE_OPTIONS=(\S+)/.exec(readFileSync("Dockerfile", "utf8")) ?? [];
const env = { SENTRY_DSN: receiver.dsn, CODIQ_ENVIRONMENT: "staging", NODE_OPTIONS: options };
const running = [];
const start = async (port, url, more = {}) => {
  const { web, base } = startWebServer({ port, dbUrl: url, env: { ...env, ...more } });
  running.push(web);
  await waitUntilUp(`${base}/api/health`);
  return base;
};
const ownLine = (fault, file) => {
  const [path, line] = placeOf(fault).split(":");
  assert.ok(path.endsWith(file) && Number(line) > 0, `${path}:${line} is not in ${file}`);
};

try {
  // ── 1. The database is away: a page and a job break ────────────────────────
  const away = "postgresql://nobody:x@127.0.0.1:1/away_test";
  const broken = await start(3397, away, { CODIQ_NOTIFICATIONS_WORKER: undefined });
  const sitemap = await fetch(`${broken}/sitemap.xml`);
  assert.equal(sitemap.status, 500);
  const { error } = await sitemap.json();
  assert.match(error.message, /[\u0621-\u064a]/, "the answer every other fault has");
  const page = await receiver.arrived((fault) => fault.tags.route === "/sitemap.xml");
  ownLine(page, "phase1-backend/src/services/crawler-files.ts");
  assert.equal(page.tags.request_id, error.requestId, "and the number the answer carried");
  assert.equal(page.environment, "staging");
  const job = await receiver.arrived((fault) => fault.tags.place === "job:outbox");
  ownLine(job, "phase1-backend/src/notifications/outbox/batch.ts");

  // ── 2. A page falls over in a browser ──────────────────────────────────────
  const base = await start(3398, dbUrl);
  const assets = readdirSync("dist/public/assets").filter((name) => name.endsWith(".js"));
  const words = "/api/public/client-errors";
  const source = "client/src/lib/crash-report.ts";
  const lines = readFileSync(source, "utf8").split("\n");
  let at;
  for (const name of assets) {
    const built = readFileSync(`dist/public/assets/${name}`, "utf8").split("\n");
    const line = built.findIndex((text) => text.includes(words));
    if (line >= 0) at = `${name}:${line + 1}:${built[line].indexOf(words) + 1}`;
  }
  const crash = { surface: "storefront", boundary: "page", kind: "TypeError", at };
  const said = await fetch(`${base}/api/public/client-errors`, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: JSON.stringify(crash),
  });
  assert.equal(said.status, 204, await said.text());
  const fallen = await receiver.arrived((fault) => fault.tags.place === "page");
  const written = lines.findIndex((text) => text.includes(words)) + 1;
  assert.equal(placeOf(fallen), `${source}:${written}`);

  // ── 3. The maps are the server's alone ─────────────────────────────────────
  const served = readdirSync("dist/public", { recursive: true });
  assert.deepEqual(
    served.filter((name) => name.endsWith(".map")),
    []
  );
  const kept = readdirSync("dist/maps");
  assert.ok(kept.length > 50, `${kept.length} maps`);
  assert.ok(!readFileSync(`dist/maps/${kept[0]}`, "utf8").includes("sourcesContent"));
  const [file] = at.split(":");
  for (const path of [`/assets/${file}.map`, `/maps/${file}.map`]) {
    const asked = await fetch(`${base}${path}`);
    assert.ok(!(await asked.text()).includes("mappings"), `${path} is not served`);
  }
  console.log(JSON.stringify({ suite: "fault-report", status: "passed", maps: kept.length }));
} finally {
  running.forEach(killTree);
  receiver.close();
  await prisma.$disconnect();
}
