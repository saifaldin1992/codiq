/**
 * ق-496, ق-497, ق-498 in a real browser — the platform owner's desk.
 *
 *   1. An announcement asks before it is sent and says how many merchants it reaches; turned back,
 *      nothing is sent; accepted with two presses, one goes out.
 *   2. A service is switched off only after the same question; turned back, it stays as it was.
 *   3. A plan's switches are the ones its merchant is shown.
 *   4. A merchant and a store past the first page are found by name; an override is written for a
 *      store chosen from the names, with no code typed.
 *   5. A refused registration goes back to the queue from its own tab.
 *      Refusing asks why, and the refused one shows it (ق-510).
 *   6. The log says what was done in Arabic: the state, the plan and the reason, no stored codes.
 *   7. When the home's numbers cannot be read it says so and asks again: it shows no zeros.
 *
 *   8. An incident that stops says what it stops, and names it before it does (ق-510).
 *   9. An order reversed by hand: the question names the amount and the commission (ق-514).
 *
 * Run: pnpm owner-desk:browser
 */
import assert from "node:assert/strict";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser, registerOwner, signInPage } from "./helpers/browser-session.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const runId = `desk${Date.now().toString(36)}`;
const { dbUrl, prisma } = await testDatabase();
const { web, base } = startWebServer({
  port: 3377,
  dbUrl,
  env: { CODIQ_ALLOW_OWNER_REGISTRATION: "true" },
});
const MINUTE = 60_000;
const WHY = `تجربة على متجر واحد ${runId}`;
const DESK = "/platform/dashboard";
const pictures = process.env.CODIQ_TEST_ARTIFACTS_DIR;

/** A merchant with a store, older than whatever is on the first page when `minutesAgo` is large. */
async function merchant(tag, minutesAgo, data = {}) {
  const createdAt = new Date(Date.now() - minutesAgo * MINUTE);
  return prisma.merchant.create({
    data: {
      email: `${runId}.${tag}@codiq.test`,
      passwordHash: "unused",
      businessName: `تاجر ${tag} ${runId}`,
      createdAt,
      ...data,
      stores: {
        create: {
          slug: `${runId}-${tag}`,
          defaultSubdomain: `${runId}-${tag}`,
          name: `متجر ${tag} ${runId}`,
          createdAt,
          isActive: data.isActive ?? true,
        },
      },
    },
    include: { stores: true },
  });
}

let browser;
try {
  await waitUntilUp(`${base}/api/health`);
  const far = await merchant("far", 60 * 24);
  for (let at = 0; at < 52; at += 1) await merchant(`n${at}`, at + 1);
  const refused = await merchant("refused", 100, { approvalStatus: "rejected", isActive: false });

  const email = `${runId}.owner@codiq.test`;
  const password = "OwnerPass123!Strong";
  await registerOwner(base, email, password);
  ({ browser } = await phoneBrowser());
  const page = await signInPage(browser, base, {
    path: "/platform/login",
    email,
    password,
    landing: `**${DESK}**`,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const picture = async (name) =>
    pictures && page.screenshot({ path: `${pictures}/desk-${name}.png`, fullPage: true });
  /** Every write the page sends, by method and address. */
  const writes = [];
  page.on("request", (request) => {
    if (request.method() !== "GET")
      writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const accept = page.getByTestId("confirm-accept");
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog"));
  const turnBack = async () => {
    await page.getByTestId("confirm-cancel").click();
    await dialog.waitFor({ state: "detached" });
  };
  const active = await prisma.merchant.count({
    where: { isActive: true, approvalStatus: "approved" },
  });
  const said = active.toLocaleString("ar-IQ-u-nu-arab");

  // ---------- 1. an announcement ----------
  await page.goto(`${base}${DESK}/messages/broadcasts`);
  await page.getByTestId("broadcast-title").fill(`تنبيه ${runId}`);
  await page.getByTestId("broadcast-body").fill("نص التنبيه لكل التجار");
  const send = page.getByTestId("broadcast-composer").getByRole("button");
  await send.click();
  await dialog.waitFor();
  await picture("announcement");
  assert.ok((await dialog.innerText()).includes(said), `it says how many: ${said}`);
  await turnBack();
  assert.deepEqual(writes, [], "turned back: nothing sent");
  await send.click();
  await accept.dblclick();
  await page.getByTestId("broadcast-sent").waitFor();
  assert.equal(await prisma.platformBroadcast.count({ where: { title: `تنبيه ${runId}` } }), 1);

  // ---------- 2. a service ----------
  await page.goto(`${base}${DESK}/services`);
  const state = page.getByTestId("services-tab").getByRole("combobox").first();
  await state.waitFor();
  const code = (await state.getAttribute("data-testid")).replace("service-state-", "");
  const stored = async () => (await prisma.service.findUniqueOrThrow({ where: { code } })).state;
  const was = await stored();
  writes.length = 0;
  await state.selectOption("disabled");
  await dialog.waitFor();
  assert.ok((await dialog.innerText()).includes(said), "how many merchants it reaches");
  await picture("service");
  await turnBack();
  assert.deepEqual([writes, await stored(), await state.inputValue()], [[], was, was]);

  // ---------- 3. what a plan opens ----------
  await page.goto(`${base}${DESK}/plans`);
  const { plans } = await (await fetch(`${base}/api/public/plans`)).json();
  const planCode = plans.at(-1).code;
  const card = page.getByTestId(`plan-card-${planCode}`);
  await card.waitFor();
  const boxes = card.locator(`[data-testid^="plan-switch-${planCode}-"]`);
  const shown = await boxes.evaluateAll((nodes) =>
    nodes.map((node) => [node.dataset.testid, node.checked])
  );
  const offered = plans.find((plan) => plan.code === planCode).switches;
  assert.deepEqual(
    Object.fromEntries(shown),
    Object.fromEntries(
      Object.entries(offered).map(([key, open]) => [`plan-switch-${planCode}-${key}`, open])
    )
  );

  // ---------- 4. past the first page, and an act by name ----------
  await page.goto(`${base}${DESK}/merchants`);
  await page.getByTestId("merchants").waitFor();
  assert.equal(await page.getByText(far.businessName).count(), 0, "not on the first page");
  await page.getByTestId("merchants-search").fill(far.businessName);
  await page.getByText(far.businessName).first().waitFor();
  await picture("merchants");
  await page.goto(`${base}${DESK}/stores`);
  await page.getByTestId("platform-stores-search").fill(far.stores[0].name);
  await page.getByText(far.stores[0].name).first().waitFor();
  await page.goto(`${base}${DESK}/services`);
  await page.getByTestId("tab-overrides").click();
  await page.getByTestId("override-store").fill(far.stores[0].name);
  await page.getByTestId(`override-store-pick-${far.stores[0].slug}`).click();
  await page.getByTestId("override-subject").selectOption({ index: 1 });
  await page.getByTestId("override-reason").fill(WHY);
  await picture("override");
  await page.getByTestId("override-submit").click();
  await page.getByTestId("override-row").filter({ hasText: far.stores[0].name }).waitFor();
  const override = await prisma.availabilityOverride.findFirstOrThrow({
    where: { storeId: far.stores[0].id },
  });
  assert.equal(override.reason, WHY);

  // ---------- 5. a refusal taken back ----------
  await page.goto(`${base}${DESK}/merchants/registration-requests`);
  await page.getByTestId("registrations-rejected").click();
  const row = page.getByTestId(`registration-request-${refused.email}`);
  await row.getByTestId("registration-reopen").click();
  await page.getByTestId("registration-notice").waitFor();
  await page.getByTestId("registrations-pending").click();
  await row.getByTestId("registration-approve").waitFor();
  await picture("registrations");
  await row.getByTestId("registration-reject").click();
  await page.getByTestId("confirm-text").fill("العنوان غير واضح");
  await picture("refuse");
  await accept.click();
  await page.getByTestId("registration-notice").waitFor();
  await page.getByTestId("registrations-rejected").click();
  await row.getByText("العنوان غير واضح").waitFor();
  await picture("refused");
  await row.getByTestId("registration-reopen").click();
  await row.waitFor({ state: "detached" });

  // ---------- 6. the log ----------
  const { id: actorId } = await prisma.platformOwner.findFirstOrThrow({ where: { email } });
  await prisma.platformAuditEvent.create({
    data: {
      entityType: "mail",
      entityLabel: "auth.password_reset",
      action: "mail_resent",
      actorKind: "platform_owner",
      actorId,
      actorLabel: "مالك",
      metadata: { count: 2 },
    },
  });
  await page.goto(`${base}${DESK}/audit`);
  const log = page.getByTestId("platform-audit-list");
  await log.getByText(WHY).waitFor();
  await picture("log");
  const lines = await log.innerText();
  for (const word of ["صار «معطّلة»", "بإرجاعه إلى الانتظار", "استعادة كلمة المرور"])
    assert.ok(lines.includes(word), word);
  assert.doesNotMatch(lines, /DISABLED|AVAILABLE|platform_|pending|_/, "no stored code");

  // ---------- 8. an incident that stops ----------
  await page.goto(`${base}${DESK}/maintenance`);
  await page.getByTestId("tab-incidents").click();
  await page.getByTestId("incident-title").fill(`عطل ${runId}`);
  await page.getByTestId("incident-message").fill("نعمل على الحل");
  await page.getByTestId("incident-blocks").check();
  writes.length = 0;
  await page.getByTestId("incident-submit").click();
  await page.getByTestId("incident-affects-missing").waitFor({ timeout: 5_000 });
  await picture("incident-nothing-named");
  assert.equal(await dialog.count(), 0, "not asked before it is complete");
  const subject = page.getByTestId("incident-affects");
  const feature = subject.locator("optgroup option").nth(1);
  const featureName = (await feature.textContent()).trim();
  await subject.selectOption(await feature.getAttribute("value"));
  await page.getByTestId("incident-affects-missing").waitFor({ state: "detached" });
  await page.getByTestId("incident-submit").click();
  await dialog.waitFor();
  await picture("incident-asks");
  assert.ok((await dialog.innerText()).includes(featureName), "the question names what stops");
  await turnBack();
  assert.deepEqual(writes, [], "nothing was sent");

  // ---------- 9. an order reversed by hand ----------
  const [store] = far.stores;
  const late = await prisma.storeOrder.create({
    data: {
      storeId: store.id,
      orderNumber: "77001",
      status: "returned",
      customerName: "زبون متأخر",
      subtotalIqd: 46_000,
      totalIqd: 46_000,
    },
  });
  await prisma.ledgerEntry.create({
    data: {
      storeId: store.id,
      orderId: late.id,
      entryType: "order_completed",
      subtotalIqd: 46_000,
      deliveryFeeIqd: 0,
      commissionIqd: 1_380,
      commissionBps: 300,
      planCode: "free",
    },
  });
  await page.goto(`${base}${DESK}/settlements`);
  await page.getByTestId("finance-adjust-store").fill(store.name);
  await page.getByTestId(`finance-adjust-store-pick-${store.slug}`).click();
  await page.getByTestId("finance-adjust-order").fill("77001");
  writes.length = 0;
  await page.getByTestId("finance-adjust-submit").click();
  await dialog.waitFor();
  await picture("adjustment");
  const asked = await dialog.innerText();
  for (const amount of [46_000, 1_380])
    assert.ok(asked.includes(amount.toLocaleString("ar-IQ-u-nu-arab")), `${amount} in ${asked}`);
  await turnBack();
  assert.deepEqual(writes, [], "turned back: nothing written");

  // ---------- 7. a home that could not be read ----------
  const overview = "**/api/platform/overview*";
  await page.route(overview, (route) => route.fulfill({ status: 503, body: "{}" }));
  await page.goto(`${base}${DESK}`);
  const again = page.getByRole("button", { name: "أعد المحاولة" }).first();
  await again.waitFor();
  await picture("home-unread");
  assert.equal(await page.getByTestId("owner-home-clear").count(), 0, "not «nothing waits»");
  await page.unroute(overview);
  await again.click();
  await page.getByTestId("owner-home-awaiting-registration_requests").click();
  await page.waitForURL(`**${DESK}/merchants/registration-requests`);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ suite: "owner-desk-browser", passed: true }));
} finally {
  await browser?.close();
  killTree(web);
  await prisma.$disconnect();
}
