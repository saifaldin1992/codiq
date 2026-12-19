/**
 * ق-332 in a real browser — /status on a phone.
 *
 *   The landing page's footer links to it; it reads the three parts with their verdicts, and an
 *   open incident turns the headline to «بعض الخدمات متأثّرة» with its message and its update.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser } from "./helpers/browser-session.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({ port: 3314, dbUrl });
const by = { createdByKind: "platform_owner", createdById: randomUUID() };
const title = `بطء في السوق ${Date.now().toString(36)}`;

let browser;
let incidentId;
const summary = {};
try {
  await waitUntilUp(`${base}/api/health`);
  const opened = await phoneBrowser();
  browser = opened.browser;
  const page = await opened.phone("visitor");

  await page.goto(`${base}/`);
  await page.getByRole("link", { name: "حالة المنصّة" }).click();
  await page.waitForURL((url) => url.pathname === "/status");
  await page.getByTestId("status-overall").waitFor();
  for (const part of ["storefronts", "database", "messages"])
    assert.ok(await page.getByTestId(`status-${part}`).isVisible(), part);
  assert.equal(await page.getByTestId("status-database").textContent(), "يعمل");
  summary.parts = true;

  const incident = await prisma.incident.create({
    data: { ...by, title, publicMessage: "بعض صفحات السوق تفتح ببطء." },
  });
  incidentId = incident.id;
  await prisma.incidentUpdate.create({
    data: { ...by, incidentId, status: "identified", message: "عرفنا السبب ونصلحه." },
  });
  await new Promise((resolve) => setTimeout(resolve, 16_000)); // the browser's 15 s cache
  await page.reload();
  const card = page.getByTestId("status-incident").filter({ hasText: title });
  await card.waitFor();
  await card.getByText("عرفنا السبب ونصلحه.").waitFor();
  // Others' open incidents may weigh more; this one alone is enough to end «كلّ شيء يعمل».
  assert.notEqual(await page.getByTestId("status-overall").textContent(), "كلّ شيء يعمل");
  summary.incident = true;

  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 390, `no sideways scroll on a phone (${width})`);
  assert.deepEqual(opened.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "status-browser", ok: true, summary }, null, 2));
} finally {
  // Updates are append-only (ق-250), so an incident is closed, never deleted.
  if (incidentId)
    await prisma.incident.update({
      where: { id: incidentId },
      data: { status: "resolved", resolvedAt: new Date() },
    });
  await browser?.close();
  await prisma.$disconnect();
  await killTree(web);
}
