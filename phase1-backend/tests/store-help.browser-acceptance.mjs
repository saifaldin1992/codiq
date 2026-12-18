/**
 * Ideas study ع-15 in a real browser — the store's «الدعم والمعلومات» page, the first Codiq
 * screen built from Astryx (Meta's design system, behind components/astryx/AstryxScope):
 *
 *   on a phone the shopper opens the store menu, follows «الدعم والمعلومات», and finds the
 *   store's WhatsApp and phone as links (shown 07…, dialled +964…), its address, the three ways
 *   to his order, and the return policy opening in place; «أين طلبي؟» moves inside the app;
 *   nothing scrolls sideways; on a wide screen the footer leads to the same page, and the
 *   Astryx cards carry the store's own accent colour.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { killTree } from "./helpers/child-process.mjs";
import { phoneBrowser } from "./helpers/browser-session.mjs";
import { registerMerchantDirect } from "./helpers/register-merchant.js";
import { startWebServer, waitUntilUp } from "./helpers/web-server.mjs";
import { merchantWithListedStore } from "./helpers/market-store.mjs";

const runId = `shelpui${Date.now().toString(36)}`;
const digits = String(Date.now()).slice(-7);
const { assertSafeTestDatabaseUrl } = await import("./helpers/test-database-guard.ts");
const dbUrl = assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL);
process.env.DATABASE_URL = dbUrl;
process.env.CODIQ_POSTGRES_URL = dbUrl;
const { prisma } = await import("../src/db/prisma.ts");
const { web, base } = startWebServer({ port: 3309, dbUrl });
const artifacts = process.env.CODIQ_TEST_ARTIFACTS_DIR ?? "/home/ubuntu";

let browser;
const storeIds = [];
try {
  await waitUntilUp(`${base}/api/health`);
  const { store } = await merchantWithListedStore(prisma, registerMerchantDirect, {
    runId,
    phone: `+96478${digits}5`.slice(0, 14),
    password: "StoreHelpUi!2026",
  });
  storeIds.push(store.id);
  await prisma.store.update({
    where: { id: store.id },
    data: {
      supportWhatsapp: "+9647701234567",
      supportPhone: "+9647801234567",
      addressLine: "شارع الربيعي",
      city: "بغداد",
      policyReturn: "يُقبل الإرجاع خلال سبعة أيّام من الاستلام.",
    },
  });

  const opened = await phoneBrowser();
  browser = opened.browser;
  const shopper = await opened.phone("shopper");
  await shopper.goto(`${base}/store/${store.slug}`);
  await shopper.getByTestId("storefront-menu").click();
  await shopper
    .getByTestId("drawer-policies")
    .getByRole("link", { name: "الدعم والمعلومات" })
    .click();
  await shopper.waitForURL(/\/help$/);
  const help = shopper.getByTestId("store-help");
  await help.getByRole("heading", { level: 1, name: "الدعم والمعلومات" }).waitFor();

  const whatsapp = help.getByTestId("help-contact-whatsapp");
  assert.equal(await whatsapp.locator("a").getAttribute("href"), "https://wa.me/9647701234567");
  assert.match(await whatsapp.innerText(), /07701234567/, "shown the Iraqi way");
  assert.equal(
    await help.getByTestId("help-contact-phone").locator("a").getAttribute("href"),
    "tel:+9647801234567"
  );
  assert.match(await help.getByTestId("help-contact-address").innerText(), /شارع الربيعي — بغداد/);
  assert.equal(await help.getByTestId("help-contact-email").count(), 0, "no email, no card");

  const policy = help.getByTestId("help-policy-return");
  await policy.getByText("سياسة الإرجاع والاستبدال").click();
  await policy.getByText("يُقبل الإرجاع خلال سبعة أيّام من الاستلام.").waitFor();
  assert.equal(await help.getByTestId("help-policy-privacy").count(), 0, "unwritten: not drawn");

  const overflow = await shopper.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  assert.ok(overflow <= 0, `nothing scrolls sideways on a phone (${overflow}px)`);
  await shopper.screenshot({ path: `${artifacts}/e15-help-phone.png`, fullPage: true });

  // In-app navigation: the page's marker survives the move, a reload would have cleared it.
  await shopper.evaluate(() => (window.__stayed = true));
  // The whole Astryx card is the target, as a thumb would press it.
  await help.getByTestId("help-track").locator("[data-astryx-pressable]").click();
  await shopper.waitForURL(/\/track$/);
  assert.equal(await shopper.evaluate(() => window.__stayed), true, "moved without a reload");

  const wide = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage();
  wide.on("pageerror", (error) => opened.errors.push(`wide: ${error}`));
  await wide.goto(`${base}/store/${store.slug}`);
  await wide.getByTestId("footer-help-link").click();
  await wide.getByTestId("store-help").waitFor();
  const colours = await wide.evaluate(() => {
    const read = (node, name) => getComputedStyle(node).getPropertyValue(name).trim();
    const scope = document.querySelector('[data-astryx-theme="neutral"]');
    const shell = document.querySelector('[data-testid="store-help"]');
    return {
      astryx: scope ? getComputedStyle(scope).getPropertyValue("--color-accent").trim() : null,
      store: read(shell, "--storefront-accent"),
    };
  });
  assert.ok(colours.astryx, "the page is inside an Astryx theme");
  assert.equal(colours.astryx, colours.store, "Astryx's accent is the store's own");
  await wide.getByTestId("help-contact-whatsapp").waitFor();
  await wide.screenshot({ path: `${artifacts}/e15-help-desktop.png`, fullPage: true });

  // ق-312: this year only (Baghdad's), and the platform's version as built — on the store's
  // footer and on the platform's own landing page.
  const year = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 4);
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  const storeFooter = await wide.locator("footer").innerText();
  assert.ok(storeFooter.includes(`© ${year} `), `this year only: ${storeFooter}`);
  assert.ok(!/20\d\d–20\d\d/.test(storeFooter), "no range of years");
  assert.equal(await wide.getByTestId("footer-version").innerText(), `v${version}`);
  await wide.goto(`${base}/`);
  const landing = wide.getByTestId("landing-copyright");
  await landing.waitFor();
  assert.ok((await landing.innerText()).includes(`© ${year} Codiq`), "this year on the landing");
  assert.equal(await wide.getByTestId("landing-version").innerText(), `v${version}`);

  assert.deepEqual(opened.errors, [], "no script errors");
  console.log(JSON.stringify({ suite: "store-help-browser", ok: true, colours }));
} finally {
  await browser?.close();
  await prisma.store
    .updateMany({ where: { id: { in: storeIds } }, data: { marketStatus: "unlisted" } })
    .catch(() => undefined);
  await prisma.$disconnect();
  await killTree(web);
}
