/** A counter with two products on its shelf, ten of each, and its till open in a real browser. */
import { merchantDesk } from "./browser-session.mjs";
import { registerMerchantDirect } from "./register-merchant.js";

export async function shopCounter(prisma, base, runId) {
  const { browser, page, store, errors } = await merchantDesk(
    prisma,
    registerMerchantDirect,
    base,
    runId
  );
  const goods = async (sku, name, priceIqd) => {
    const { variants } = await prisma.product.create({
      data: { storeId: store.id, sku, name, priceIqd, isActive: true },
      include: { variants: true },
    });
    const where = { id: variants[0].id };
    await prisma.productVariant.update({ where, data: { stockQuantity: 10 } });
    return variants[0].id;
  };
  const cup = await goods("CUP", "كوب خزف أزرق", 6000);
  const plate = await goods("PLATE", "صحن تقديم كبير", 15_000);
  await prisma.posDevice.create({
    data: { storeId: store.id, label: "كاشير الواجهة", deviceShort: "K7M2" },
  });
  const stock = async (id) =>
    (await prisma.productVariant.findUniqueOrThrow({ where: { id } })).stockQuantity;
  // The printer: what would have come out of it.
  await page.context().addInitScript(() => {
    window.papers = [];
    window.print = () =>
      window.papers.push(document.querySelector("[data-print-root] .cq-paper").textContent);
  });
  const at = (id) => page.getByTestId(id);
  /** Scans one product into the sale. */
  const scan = async (code) => {
    await at("till-scan").fill(code);
    await page.keyboard.press("Enter");
    await at(`till-line-qty-${code === "CUP" ? cup : plate}`).waitFor();
  };
  const till = `${base}/merchant/stores/${store.slug}/till`;
  return { browser, page, store, errors, cup, plate, stock, at, scan, till };
}
