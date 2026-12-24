/**
 * A store with enough in it to need every «عرض المزيد»: for suites that walk its pages. Written
 * straight in the database; how each thing comes to be is proven where it is made.
 */

const HOUR = 60 * 60 * 1000;

async function products(prisma, storeId, categoryId, count) {
  const rows = [];
  for (let n = 1; n <= count; n += 1) {
    const product = await prisma.product.create({
      data: {
        storeId,
        sku: `SH-${n}`,
        name: `عطر رقم ${n}`,
        description: "رائحة هادئة",
        priceIqd: 25_000,
        stockQuantity: 50,
        lowStockThreshold: 0,
        categoryId,
      },
      include: { variants: { select: { id: true } } },
    });
    rows.push({ ...product, variantId: product.variants[0].id });
  }
  return rows;
}

const picture = (storeId, productId, sortOrder) => ({
  storeId,
  productId,
  objectKey: `shelf/${productId}/${sortOrder}`,
  contentType: "image/png",
  byteSize: 100,
  sortOrder,
});

/** The oldest product: three pictures and a review per buyer. The newest: on sale at 20,000. */
export async function stockedShelf(prisma, storeId, { count = 30, reviews = 25 } = {}) {
  const category = await prisma.productCategory.create({
    data: { storeId, name: "عطور", normalizedName: "عطور" },
  });
  const rows = await products(prisma, storeId, category.id, count);
  const [pictured] = rows;
  const sale = rows[rows.length - 1];
  await prisma.productImage.createMany({
    data: [0, 1, 2].map((at) => picture(storeId, pictured.id, at)),
  });
  await prisma.product.update({
    where: { id: sale.id },
    data: {
      salePercent: 20,
      saleStartsAt: new Date(Date.now() - HOUR),
      saleEndsAt: new Date(Date.now() + 24 * HOUR),
    },
  });
  const collection = await prisma.storeCollection.create({
    data: { storeId, title: "عروض الموسم", showInMenu: true },
  });
  await prisma.storeCollectionProduct.createMany({
    data: rows.map((row, position) => ({
      storeId,
      collectionId: collection.id,
      productId: row.id,
      position,
    })),
  });
  const bundle = await prisma.productBundle.create({
    data: {
      storeId,
      name: "حزمة العيد",
      priceIqd: 60_000,
      items: {
        create: [
          { variantId: rows[2].variantId, quantity: 2, position: 0 },
          { variantId: rows[3].variantId, quantity: 1, position: 1 },
        ],
      },
    },
  });
  for (let n = 1; n <= reviews; n += 1) await review(prisma, storeId, pictured, n);
  return { category, rows, pictured, sale, collection, bundle };
}

/** One more buyer of `product`: his completed order, and what he said of it. */
async function review(prisma, storeId, product, n) {
  const customer = await prisma.customer.create({
    data: { storeId, fullName: `زبون ${n}`, passwordHash: "x" },
  });
  const order = await completedOrder(prisma, storeId, customer.id, [product], `SHR-${n}`);
  await prisma.productReview.create({
    data: {
      storeId,
      productId: product.id,
      customerId: customer.id,
      orderId: order.id,
      rating: (n % 5) + 1,
      body: `رأي رقم ${n}`,
    },
  });
}

export function completedOrder(prisma, storeId, customerId, bought, orderNumber) {
  const total = bought.reduce((sum, product) => sum + product.priceIqd, 0);
  return prisma.storeOrder.create({
    data: {
      storeId,
      customerId,
      orderNumber,
      status: "completed",
      source: "storefront",
      customerName: "سارة كريم",
      recipientPhone: "+9647701234567",
      shippingGovernorate: "Baghdad",
      shippingAddressLine1: "حي الجامعة، شارع الربيع",
      shippingAddressLine2: "بغداد",
      shippingLandmark: "قرب جامع الرحمن",
      customerNote: "اتصلوا قبل الوصول",
      paymentMethodCode: "cod",
      subtotalIqd: total,
      totalIqd: total,
      items: {
        create: bought.map((product) => ({
          productId: product.id,
          variantId: product.variantId,
          productName: product.name,
          variantName: "50 مل",
          sku: product.sku,
          quantity: 1,
          unitPriceIqd: product.priceIqd,
          lineTotalIqd: product.priceIqd,
        })),
      },
    },
  });
}
