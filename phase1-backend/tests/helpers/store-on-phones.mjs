/**
 * A real store on its own server: its merchant signed in on his phone, every governorate at one
 * fee, and as many shoppers as a suite asks for, each on a phone of their own. Call `close()` last.
 * With SHOTS set to a folder, `shot(page, name)` keeps a picture there.
 */
import assert from "node:assert/strict";
import { merchantOnPhone } from "./browser-session.mjs";
import { killTree } from "./child-process.mjs";
import { registerMerchantDirect } from "./register-merchant.js";
import { startWebServer, testDatabase, waitUntilUp } from "./web-server.mjs";

const WAIT = 12_000;

export async function storeOnPhones({ runId, port, feeIqd }) {
  const { dbUrl, prisma } = await testDatabase();
  const { web, base } = startWebServer({ port, dbUrl });
  let browser;
  const close = async () => {
    await browser?.close();
    await killTree(web);
    await prisma.$disconnect();
  };
  try {
    const { createStoreFoundation: openStore } =
      await import("../../src/services/store-bootstrap.service.ts");
    await waitUntilUp(`${base}/api/health`);
    const opened = await merchantOnPhone(prisma, registerMerchantDirect, base, {
      runId,
      openStore: (data) => openStore(data),
    });
    browser = opened.browser;
    opened.page.setDefaultTimeout(WAIT);
    const { devices } = await import("playwright");
    const shopper = async () => {
      const page = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
      page.setDefaultTimeout(WAIT);
      page.on("pageerror", (error) => opened.errors.push(String(error)));
      return page;
    };
    const putInCart = async (page, productId, quantity = 1) => {
      const added = await page.request.post(`${base}/api/store/${runId}/cart/items`, {
        headers: { origin: base },
        data: { productId, quantity },
      });
      assert.equal(added.status(), 200, await added.text());
    };
    const shot = (page, name) =>
      process.env.SHOTS
        ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })
        : null;
    await prisma.deliveryRate.updateMany({
      where: { storeId: opened.store.id },
      data: { isEnabled: true, amountIqd: feeIqd },
    });
    return { ...opened, prisma, base, shopper, putInCart, shot, close };
  } catch (error) {
    await close();
    throw error;
  }
}
