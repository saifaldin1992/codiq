/**
 * What a merchant of two stores has: five categories, two hundred products and two employees.
 * Written straight in the database; how each thing comes to be is proven where it is made.
 *
 *   the older store   «قمصان» 20 and «أحذية» 40, on sale but two drafts; «قديم» 20, hidden by
 *                     him; «حقائب» 30; and 10 products under no category
 *   the newer store   «ساعات», 80
 */
const DAY = 86_400_000;

/** `count` products of one category, the first of them the oldest. */
async function shelf(prisma, storeId, categoryId, { sku, count, drafts = 0 }) {
  await prisma.product.createMany({
    data: Array.from({ length: count }, (_, at) => ({
      ...{ storeId, categoryId, sku: `${sku}-${at + 1}`, name: `${sku} رقم ${at + 1}` },
      ...{ priceIqd: 10_000, stockQuantity: 50, lowStockThreshold: 0, isActive: at >= drafts },
      createdAt: new Date(Date.now() - 90 * DAY + at * 60_000),
    })),
  });
}

export async function twoStores(prisma, { id: olderId, slug, merchantId }) {
  const newer = await prisma.store.create({
    data: {
      ...{ merchantId, name: "الفرع الثاني", slug: `${slug}-second` },
      defaultSubdomain: `${slug}-second`,
    },
  });
  await prisma.deliveryRate.createMany({
    data: [olderId, newer.id].map((storeId) => ({
      ...{ storeId, governorate: "Baghdad", amountIqd: 3000, isEnabled: true },
    })),
    skipDuplicates: true,
  });
  const categories = {};
  const category = async (storeId, name, position, hidden = false) => {
    const row = await prisma.productCategory.create({
      data: { storeId, name, normalizedName: name, position, hidden },
    });
    categories[name] = row.id;
    return row.id;
  };
  const shirts = await category(olderId, "قمصان", 1);
  const old = await category(olderId, "قديم", 2, true);
  const shoes = await category(olderId, "أحذية", 3);
  const bags = await category(olderId, "حقائب", 4);
  const watches = await category(newer.id, "ساعات", 1);
  await shelf(prisma, olderId, shirts, { sku: "SHIRT", count: 20, drafts: 2 });
  await shelf(prisma, olderId, old, { sku: "OLD", count: 20 });
  await shelf(prisma, olderId, shoes, { sku: "SHOE", count: 40 });
  await shelf(prisma, olderId, bags, { sku: "BAG", count: 30 });
  await shelf(prisma, olderId, null, { sku: "LOOSE", count: 10 });
  await shelf(prisma, newer.id, watches, { sku: "WATCH", count: 80 });
  return { newer, categories };
}

/** Everything a plan may put away, as it stands: to say that it came back as it was. */
export async function standing(prisma, merchantId) {
  const store = { merchantId };
  const orderBy = { id: "asc" };
  return {
    stores: await prisma.store.findMany({
      ...{ where: store, orderBy },
      select: { slug: true, status: true, isActive: true, vacationMode: true },
    }),
    categories: await prisma.productCategory.findMany({
      ...{ where: { store }, orderBy, select: { name: true, hidden: true } },
    }),
    products: await prisma.product.findMany({
      ...{ where: { store }, orderBy, select: { sku: true, isActive: true } },
    }),
    seats: await prisma.storeStaffMembership.findMany({
      ...{ where: { store }, orderBy, select: { id: true, isActive: true } },
    }),
  };
}
