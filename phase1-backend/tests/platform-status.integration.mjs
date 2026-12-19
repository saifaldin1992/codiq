/**
 * ق-332 (24، D-60) — the public status page's one read.
 *
 *   1. Anyone may read it, briefly cached; verdicts only — no host, no count, no staff id, no
 *      `affects` or `blocks` (those are the platform's own switches).
 *   2. An open minor incident makes the page «degraded» and shows its updates, newest first; a
 *      major one makes it «major_outage»; resolved, it moves to the last-14-days list.
 *   3. Maintenance for the platform shows (live or coming), a store's own window does not, and
 *      a cancelled one does not.
 *
 * Run: pnpm status:test
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");
const { createApp } = await import("../src/http/app.ts");

const server = createApp().listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const tag = `status-${Date.now().toString(36)}`;
const by = { createdByKind: "platform_owner", createdById: randomUUID() };
const HOUR = 3600_000;

async function read() {
  const response = await fetch(`${base}/public/status`);
  const text = await response.text();
  return { status: response.status, headers: response.headers, text, body: JSON.parse(text) };
}

const made = { incidents: [], windows: [] };
try {
  // ── 1. public, cached, verdicts only ──
  const othersOpen = await prisma.incident.count({ where: { status: { not: "resolved" } } });
  const first = await read();
  assert.equal(first.status, 200, first.text);
  assert.equal(first.headers.get("cache-control"), "public, max-age=15, s-maxage=30");
  assert.deepEqual(
    first.body.components.map((part) => part.code),
    ["storefronts", "database", "messages"]
  );
  assert.equal(first.body.components[1].verdict, "operational");
  if (othersOpen === 0 && first.body.components[2].verdict === "operational")
    assert.equal(first.body.overall, "operational");

  // ── 2. incidents ──
  const minor = await prisma.incident.create({
    data: {
      ...by,
      title: `${tag} بطء في فتح المتاجر`,
      publicMessage: "نحقّق في بطء فتح بعض المتاجر.",
      affects: ["storefront"],
      blocks: true,
    },
  });
  made.incidents.push(minor.id);
  await prisma.incidentUpdate.create({
    data: { ...by, incidentId: minor.id, status: "investigating", message: "بدأنا التحقيق." },
  });
  await new Promise((resolve) => setTimeout(resolve, 5));
  await prisma.incidentUpdate.create({
    data: { ...by, incidentId: minor.id, status: "identified", message: "وجدنا السبب." },
  });
  const degraded = await read();
  const shown = degraded.body.incidents.find((incident) => incident.id === minor.id);
  assert.ok(shown, "an open incident is shown");
  assert.equal(shown.publicMessage, "نحقّق في بطء فتح بعض المتاجر.");
  assert.deepEqual(
    shown.updates.map((update) => update.message),
    ["وجدنا السبب.", "بدأنا التحقيق."]
  );
  assert.notEqual(degraded.body.overall, "operational");
  for (const secret of ["createdById", "createdByKind", "affects", "blocks", by.createdById])
    assert.ok(!degraded.text.includes(secret), `${secret} stays private`);

  await prisma.incident.update({ where: { id: minor.id }, data: { severity: "major" } });
  assert.equal((await read()).body.overall, "major_outage");

  await prisma.incident.update({
    where: { id: minor.id },
    data: { status: "resolved", resolvedAt: new Date() },
  });
  const after = await read();
  assert.ok(!after.body.incidents.some((incident) => incident.id === minor.id));
  assert.ok(
    after.body.resolved.some((incident) => incident.id === minor.id),
    "recently fixed"
  );

  // ── 3. maintenance ──
  const now = Date.now();
  const window = (data) =>
    prisma.maintenanceWindow.create({
      data: { ...by, messageAr: `${tag} ${data.scope}`, ...data },
    });
  const live = await window({
    scope: "platform",
    startsAt: new Date(now - HOUR),
    endsAt: new Date(now + HOUR),
  });
  const coming = await window({
    scope: "platform",
    startsAt: new Date(now + 2 * 24 * HOUR),
    endsAt: new Date(now + 2 * 24 * HOUR + HOUR),
  });
  const store = await prisma.store.findFirstOrThrow({ select: { id: true } });
  const own = await window({
    scope: "store",
    storeId: store.id,
    startsAt: new Date(now + HOUR),
    endsAt: new Date(now + 2 * HOUR),
  });
  const cancelled = await window({
    scope: "platform",
    startsAt: new Date(now + HOUR),
    endsAt: new Date(now + 2 * HOUR),
    status: "cancelled",
    cancelledAt: new Date(),
    cancelledByKind: by.createdByKind,
    cancelledById: by.createdById,
  });
  made.windows.push(live.id, coming.id, own.id, cancelled.id);
  const planned = (await read()).body.maintenance;
  const ids = planned.map((row) => row.id);
  assert.ok(ids.includes(live.id) && ids.includes(coming.id), "platform windows are shown");
  assert.ok(!ids.includes(own.id), "a store's own window is not");
  assert.ok(!ids.includes(cancelled.id), "a cancelled window is not");
  assert.equal(planned.find((row) => row.id === live.id).live, true);
  assert.equal(planned.find((row) => row.id === coming.id).live, false);

  console.log("platform-status.integration OK");
} finally {
  await prisma.maintenanceWindow.deleteMany({ where: { id: { in: made.windows } } });
  // Updates are append-only (ق-250), so an incident is closed, never deleted.
  await prisma.incident.updateMany({
    where: { id: { in: made.incidents }, status: { not: "resolved" } },
    data: { status: "resolved", resolvedAt: new Date() },
  });
  server.close();
  await prisma.$disconnect();
}
