/**
 * ق-527 — the platform is stopped on purpose, and its owner is mailed. The watch runs in the
 * Worker, outside the server (deploy/cloudflare/src/watch.ts); here it looks at the real built
 * server, which is started, stopped and started again, and mails through a stand-in for Resend.
 *
 * Run: pnpm platform-watch:test
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { killTree } from "./helpers/child-process.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const { watchPlatform, readiness, resendMail } =
  await import("../../deploy/cloudflare/src/watch.ts");
const { dbUrl, prisma } = await testDatabase();
const PORT = 3395;
const start = async () => {
  const { web, base } = startWebServer({ port: PORT, dbUrl });
  await waitUntilUp(`${base}/api/ready`);
  return { web, base };
};

/** Stopped, and gone: a server finishes what it is doing before it leaves. */
const stop = () => {
  const gone = once(running.web, "exit");
  killTree(running.web);
  return gone;
};

const mails = [];
let refuse = false;
const resend = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  if (!refuse) mails.push({ key: request.headers.authorization, ...JSON.parse(body) });
  response.writeHead(refuse ? 500 : 200).end("{}");
}).listen(0);
const settings = { key: "re_test", from: "كودك <no-reply@codiq.test>", to: "owner@codiq.test" };
const mail = resendMail(settings, `http://127.0.0.1:${resend.address().port}`);

let running = await start();
try {
  let kept;
  let clock = Date.parse("2026-12-26T09:00:00Z");
  const memory = { read: async () => kept, write: async (state) => void (kept = state) };
  const look = readiness((signal) => fetch(`${running.base}/api/ready`, { signal }));
  const tick = async () => {
    clock += 5 * 60 * 1000;
    await watchPlatform({ look, memory, mail, now: clock });
  };

  await tick();
  assert.equal(mails.length, 0, "a platform that answers says nothing");
  assert.deepEqual([kept.lookedAt, kept.wrong], [clock, null], "and that it was asked is kept");

  await stop();
  await tick();
  assert.equal(mails.length, 0, "one missed answer may be a restart");
  refuse = true;
  await assert.rejects(tick(), /refused/);
  assert.equal(kept.lookedAt, clock, "whatever became of the mail");
  assert.ok(kept.wrong);
  refuse = false;
  await tick();
  assert.equal(mails.length, 1, "a mail that did not leave is sent at the next look");
  await tick();
  assert.equal(mails.length, 1, "and one outage is one mail");
  assert.equal(mails[0].key, "Bearer re_test");
  assert.deepEqual([mails[0].from, mails[0].to], [settings.from, [settings.to]]);
  assert.match(mails[0].subject, /المنصة متوقفة/);

  running = await start();
  await tick();
  await tick();
  assert.equal(mails.length, 2, "its return is said once");
  assert.match(mails[1].subject, /عادت/);
  assert.match(mails[1].text, /20 دقيقة/);

  // Nobody to mail yet: the looks are kept for the monitor outside all the same (ق-574).
  kept = undefined;
  const alone = { look: async () => "503", memory, mail: null };
  for (const now of [1, 2, 3]) await watchPlatform({ ...alone, now });
  assert.deepEqual([kept.missed, kept.lookedAt, kept.told], [3, 3, false]);

  // An answer that is not «ready» is no answer: the server is up, its database is not.
  const sick = readiness(async () => new Response("{}", { status: 503 }));
  assert.match(await sick(), /503/);
  const silent = readiness((signal) => {
    return new Promise((_, fail) => signal.addEventListener("abort", () => fail(signal.reason)));
  }, 50);
  assert.ok(await silent(), "a server that never answers is not waited for");

  console.log(JSON.stringify({ suite: "platform-watch", status: "passed" }));
} finally {
  killTree(running.web);
  resend.close();
  await prisma.$disconnect();
}
