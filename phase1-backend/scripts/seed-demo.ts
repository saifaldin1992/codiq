/**
 * codiq P27-7 — demo environment seed.
 *
 * WHAT THIS IS — wipes the demo database and rebuilds one realistic Iraqi store, idempotently
 * (truncate + rebuild), so every screen a prospect opens has content. Meant to run nightly.
 *
 * DEMO LOGINS (documented for prospects; safe to publish — this database holds
 * nothing but fabricated data and is wiped every night):
 *   merchant : demo@codiq.iq        / CodiqDemo2026!
 *   staff    : staff.demo@codiq.iq  / CodiqDemoStaff2026!   (store: demo-store)
 *   customer : +9647701000001       / CodiqDemoCustomer2026!
 * One-click guest entry needs no credentials at all: POST /api/public/demo-login,
 * or the /demo page in the client.
 *
 * TWO REFUSALS BEFORE ANY WRITE (assertDemoSeedTarget):
 *   1. CODIQ_DEMO_MODE must be exactly "true";
 *   2. the database's HOST or NAME contains "demo", or CODIQ_DEMO_DATABASE_HOST names its host
 *      (ق-257: «demo» in a password or user name no longer passes).
 * Either missing: exit non-zero having touched nothing — it runs first, unconditionally.
 *
 * Run: pnpm demo:seed
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPasswordHash } from "../src/auth/identity.js";
import { config, demoModeFromEnv } from "../src/config.js";
import { resolveCodiqDatabaseUrl } from "../src/db/database-url.js";
import { prisma } from "../src/db/prisma.js";
import {
  DEMO_MERCHANT_EMAIL,
  DEMO_MERCHANT_PASSWORD,
  DEMO_STAFF_EMAIL,
  DEMO_STAFF_PASSWORD,
  DEMO_STORE_SLUG,
} from "../src/demo/demo-mode.js";
import { createStoreFoundation } from "../src/services/store-bootstrap.service.js";
import { seatCustomer } from "./seed/customers.js";
import { daysAgo } from "./seed/days.js";
import { placePastOrders } from "./seed/past-orders.js";
import { stockShelf, type ShelfProduct, type ShelfSection } from "./seed/shelf.js";

export const DEMO_CUSTOMER_PASSWORD = "CodiqDemoCustomer2026!";
const DEMO_STORE_NAME = "متجر رواء";
const DEMO_BUSINESS_NAME = "رواء للتجارة العامة";
const DEMO_PLAN_CODE = "growth";

/**
 * The two refusals. Exported so the integration suite can prove them directly
 * without pointing the destructive path at a non-demo database.
 */
export function assertDemoSeedTarget(environment: NodeJS.ProcessEnv = process.env): string {
  if (!demoModeFromEnv(environment)) {
    throw new Error(
      'Refusing to seed: CODIQ_DEMO_MODE must be "true". This script only ever runs in the demo environment.'
    );
  }
  const databaseUrl = resolveCodiqDatabaseUrl(environment);
  const { hostname, pathname } = new URL(databaseUrl);
  const database = decodeURIComponent(pathname.slice(1));
  const named = environment.CODIQ_DEMO_DATABASE_HOST?.trim().toLowerCase();
  if (!/demo/i.test(`${hostname} ${database}`) && named !== hostname) {
    throw new Error(
      `Refusing to seed: ${hostname}/${database} is not a demo database — its host or name must contain "demo", or CODIQ_DEMO_DATABASE_HOST must name its host.`
    );
  }
  return databaseUrl;
}

/** Everything tenant-owned. `plans`, `plan_features` and `platform_settings` are migration-owned and survive. */
const TENANT_TABLES = [
  "storefront_rate_limits",
  "store_marketing_settings",
  "order_prescriptions",
  "coupon_redemptions",
  "coupons",
  "settlements",
  "ledger_entries",
  "notification_outbox",
  "staff_sessions",
  "staff_membership_permission_overrides",
  "store_staff_memberships",
  "staff",
  "inventory_reservations",
  "checkout_requests",
  "cart_items",
  "shopping_carts",
  "customer_addresses",
  "order_status_events",
  "order_items",
  "store_orders",
  "inventory_movements",
  "product_images",
  "product_variants",
  "products",
  "product_categories",
  "customer_sessions",
  "customers",
  "merchant_sessions",
  "stores",
  "plan_upgrade_requests",
  "merchant_subscriptions",
  "merchants",
  "platform_owner_sessions",
  "platform_owners",
].join(", ");

/** Nested tree: three roots, five children — enough to show the hierarchy in the picker. */
const CATEGORY_TREE: ShelfSection[] = [
  { name: "إلكترونيات", children: ["هواتف وأجهزة لوحية", "سماعات وصوتيات"] },
  { name: "المنزل والمطبخ", children: ["أجهزة صغيرة"] },
  { name: "أزياء", children: ["رجالي", "نسائي"] },
];

const PRODUCTS: ShelfProduct[] = [
  {
    sku: "PHN-NOVA12",
    name: "هاتف نوفا 12",
    description: "هاتف ذكي بشاشة AMOLED قياس 6.7 بوصة وبطارية 5000 ملي أمبير.",
    priceIqd: 420_000,
    stockQuantity: 14,
    lowStockThreshold: 4,
    category: "هواتف وأجهزة لوحية",
    variants: [
      {
        sku: "PHN-NOVA12-128",
        name: "سعة 128 غيغابايت",
        priceIqd: 420_000,
        stockQuantity: 9,
        options: { السعة: "128GB" },
      },
      {
        sku: "PHN-NOVA12-256",
        name: "سعة 256 غيغابايت",
        priceIqd: 495_000,
        stockQuantity: 5,
        options: { السعة: "256GB" },
      },
    ],
  },
  {
    sku: "TAB-S9LITE",
    name: "جهاز لوحي تاب إس لايت",
    description: "جهاز لوحي بشاشة 10.4 بوصة مع قلم رقمي.",
    priceIqd: 310_000,
    stockQuantity: 8,
    lowStockThreshold: 3,
    category: "هواتف وأجهزة لوحية",
  },
  {
    sku: "AUD-AIRPRO",
    name: "سماعة أذن لاسلكية إير برو",
    description: "عزل ضوضاء نشط وعمر بطارية 28 ساعة مع علبة الشحن.",
    priceIqd: 95_000,
    stockQuantity: 26,
    lowStockThreshold: 6,
    category: "سماعات وصوتيات",
    variants: [
      {
        sku: "AUD-AIRPRO-WHT",
        name: "أبيض لؤلؤي",
        priceIqd: 95_000,
        stockQuantity: 15,
        options: { اللون: "أبيض" },
      },
      {
        sku: "AUD-AIRPRO-BLK",
        name: "أسود مطفي",
        priceIqd: 95_000,
        stockQuantity: 11,
        options: { اللون: "أسود" },
      },
    ],
  },
  {
    sku: "AUD-STUDIO",
    name: "سماعة رأس ستوديو",
    description: "سماعة رأس سلكية للاستوديو بمشبك أذن مريح.",
    priceIqd: 145_000,
    stockQuantity: 7,
    lowStockThreshold: 3,
    category: "سماعات وصوتيات",
  },
  {
    sku: "ACC-CHG65",
    name: "شاحن سريع 65 واط",
    description: "شاحن جداري بثلاثة منافذ يدعم الشحن السريع للحواسيب المحمولة.",
    priceIqd: 32_000,
    stockQuantity: 40,
    lowStockThreshold: 10,
    category: "إلكترونيات",
  },
  {
    sku: "WCH-FIT3",
    name: "ساعة ذكية فيت 3",
    description: "تتبع النوم ومعدل النبض ومقاومة الماء حتى 50 متراً.",
    priceIqd: 175_000,
    stockQuantity: 12,
    lowStockThreshold: 4,
    category: "إلكترونيات",
    variants: [
      {
        sku: "WCH-FIT3-SIL",
        name: "حزام سيليكون",
        priceIqd: 175_000,
        stockQuantity: 8,
        options: { الحزام: "سيليكون" },
      },
      {
        sku: "WCH-FIT3-LTH",
        name: "حزام جلد طبيعي",
        priceIqd: 198_000,
        stockQuantity: 4,
        options: { الحزام: "جلد" },
      },
    ],
  },
  {
    sku: "HOM-KETTLE",
    name: "غلاية كهربائية 1.7 لتر",
    description: "غلاية ستانلس ستيل بإيقاف تلقائي عند الغليان.",
    priceIqd: 48_000,
    stockQuantity: 22,
    lowStockThreshold: 5,
    category: "أجهزة صغيرة",
  },
  {
    sku: "HOM-BLEND",
    name: "خلاط متعدد السرعات",
    description: "خلاط 800 واط بوعاء زجاجي سعة 1.5 لتر.",
    priceIqd: 87_000,
    stockQuantity: 9,
    lowStockThreshold: 3,
    category: "أجهزة صغيرة",
  },
  {
    sku: "HOM-PREP12",
    name: "طقم أواني تحضير 12 قطعة",
    description: "طقم أوعية تحضير بأغطية محكمة، آمن في غسالة الصحون.",
    priceIqd: 65_000,
    stockQuantity: 16,
    lowStockThreshold: 4,
    category: "المنزل والمطبخ",
  },
  {
    sku: "APP-SHIRT",
    name: "قميص قطني كلاسيكي",
    description: "قطن مصري 100% بقصة مريحة تناسب العمل والمناسبات.",
    priceIqd: 28_000,
    stockQuantity: 44,
    lowStockThreshold: 8,
    category: "رجالي",
    variants: [
      {
        sku: "APP-SHIRT-S",
        name: "قياس S",
        priceIqd: 28_000,
        stockQuantity: 9,
        options: { القياس: "S" },
      },
      {
        sku: "APP-SHIRT-M",
        name: "قياس M",
        priceIqd: 28_000,
        stockQuantity: 16,
        options: { القياس: "M" },
      },
      {
        sku: "APP-SHIRT-L",
        name: "قياس L",
        priceIqd: 28_000,
        stockQuantity: 13,
        options: { القياس: "L" },
      },
      {
        sku: "APP-SHIRT-XL",
        name: "قياس XL",
        priceIqd: 30_000,
        stockQuantity: 6,
        options: { القياس: "XL" },
      },
    ],
  },
  // Deliberately below its threshold so the low-stock badge and the low-stock
  // notification preference have something real to point at.
  {
    sku: "APP-JACKET",
    name: "جاكيت شتوي مبطن",
    description: "جاكيت مقاوم للماء ببطانة حرارية خفيفة.",
    priceIqd: 96_000,
    stockQuantity: 2,
    lowStockThreshold: 5,
    category: "رجالي",
  },
  {
    sku: "APP-ABAYA",
    name: "عباءة كتان مطرزة",
    description: "كتان طبيعي بتطريز يدوي على الأكمام.",
    priceIqd: 72_000,
    stockQuantity: 18,
    lowStockThreshold: 4,
    category: "نسائي",
    variants: [
      {
        sku: "APP-ABAYA-38",
        name: "قياس 38",
        priceIqd: 72_000,
        stockQuantity: 7,
        options: { القياس: "38" },
      },
      {
        sku: "APP-ABAYA-40",
        name: "قياس 40",
        priceIqd: 72_000,
        stockQuantity: 6,
        options: { القياس: "40" },
      },
      {
        sku: "APP-ABAYA-42",
        name: "قياس 42",
        priceIqd: 75_000,
        stockQuantity: 5,
        options: { القياس: "42" },
      },
    ],
  },
];

/** Enabled for a handful of governorates only — an unconfigured one must still refuse delivery. */
const DEMO_RATES = { Baghdad: 5_000, Basra: 8_000, Erbil: 7_000, Najaf: 6_000, Karbala: 6_000 };
const ENABLED_DELIVERY_RATES = Object.entries(DEMO_RATES);

type SeededOrderLine = { sku: string; quantity: number };
type SeededOrder = {
  number: string;
  status: string;
  daysAgo: number;
  customer: 0 | 1 | null;
  customerName: string;
  governorate: string;
  addressLine1: string;
  lines: SeededOrderLine[];
  coupon?: "WELCOME10";
  /** completed → a ledger entry; returned → completion plus its reversal. */
  paymentStatus?: "paid" | "unpaid";
};

/**
 * Fifteen orders spread across 45 days and every status the lifecycle allows, so
 * the sales series, the status funnel and the finance ledger all render curves
 * instead of empty states.
 */
const ORDERS: SeededOrder[] = [
  {
    number: "DMO-1001",
    status: "completed",
    daysAgo: 42,
    customer: 0,
    customerName: "زينب الجبوري",
    governorate: "Baghdad",
    addressLine1: "الكرادة، شارع 62",
    lines: [
      { sku: "PHN-NOVA12-128", quantity: 1 },
      { sku: "ACC-CHG65", quantity: 1 },
    ],
    paymentStatus: "paid",
  },
  {
    number: "DMO-1002",
    status: "completed",
    daysAgo: 36,
    customer: 1,
    customerName: "أحمد الربيعي",
    governorate: "Basra",
    addressLine1: "العشار، قرب ساحة أم البروم",
    lines: [{ sku: "AUD-AIRPRO-BLK", quantity: 2 }],
    paymentStatus: "paid",
  },
  {
    number: "DMO-1003",
    status: "completed",
    daysAgo: 29,
    customer: 0,
    customerName: "زينب الجبوري",
    governorate: "Baghdad",
    addressLine1: "الكرادة، شارع 62",
    lines: [{ sku: "APP-SHIRT-M", quantity: 3 }],
    coupon: "WELCOME10",
    paymentStatus: "paid",
  },
  {
    number: "DMO-1004",
    status: "completed",
    daysAgo: 24,
    customer: 1,
    customerName: "أحمد الربيعي",
    governorate: "Basra",
    addressLine1: "العشار، قرب ساحة أم البروم",
    lines: [{ sku: "WCH-FIT3-LTH", quantity: 1 }],
    paymentStatus: "paid",
  },
  {
    number: "DMO-1005",
    status: "completed",
    daysAgo: 21,
    customer: null,
    customerName: "مصطفى الحسن",
    governorate: "Erbil",
    addressLine1: "عنكاوا، شارع الكنائس",
    lines: [
      { sku: "HOM-BLEND", quantity: 1 },
      { sku: "HOM-KETTLE", quantity: 1 },
    ],
    paymentStatus: "paid",
  },
  {
    number: "DMO-1006",
    status: "cancelled",
    daysAgo: 18,
    customer: null,
    customerName: "هدى الساعدي",
    governorate: "Najaf",
    addressLine1: "حي السلام، محلة 204",
    lines: [{ sku: "TAB-S9LITE", quantity: 1 }],
  },
  {
    number: "DMO-1007",
    status: "completed",
    daysAgo: 15,
    customer: 0,
    customerName: "زينب الجبوري",
    governorate: "Baghdad",
    addressLine1: "الكرادة، شارع 62",
    lines: [
      { sku: "APP-ABAYA-40", quantity: 1 },
      { sku: "APP-SHIRT-L", quantity: 1 },
    ],
    paymentStatus: "paid",
  },
  {
    number: "DMO-1008",
    status: "rejected",
    daysAgo: 13,
    customer: null,
    customerName: "علي الدليمي",
    governorate: "Karbala",
    addressLine1: "حي الحسين، شارع 14",
    lines: [{ sku: "AUD-STUDIO", quantity: 1 }],
  },
  // Returned within the 15-day reversal window (ADR-006), so the ledger shows the
  // automatic reversal exactly as the live lifecycle would have written it.
  {
    number: "DMO-1009",
    status: "returned",
    daysAgo: 10,
    customer: 1,
    customerName: "أحمد الربيعي",
    governorate: "Basra",
    addressLine1: "العشار، قرب ساحة أم البروم",
    lines: [{ sku: "HOM-PREP12", quantity: 2 }],
    paymentStatus: "paid",
  },
  {
    number: "DMO-1010",
    status: "out_for_delivery",
    daysAgo: 4,
    customer: 0,
    customerName: "زينب الجبوري",
    governorate: "Baghdad",
    addressLine1: "الكرادة، شارع 62",
    lines: [{ sku: "PHN-NOVA12-256", quantity: 1 }],
  },
  {
    number: "DMO-1011",
    status: "preparation",
    daysAgo: 3,
    customer: null,
    customerName: "نور العبيدي",
    governorate: "Erbil",
    addressLine1: "شقلاوة، الشارع العام",
    lines: [{ sku: "APP-JACKET", quantity: 1 }],
  },
  {
    number: "DMO-1012",
    status: "processing",
    daysAgo: 2,
    customer: 1,
    customerName: "أحمد الربيعي",
    governorate: "Basra",
    addressLine1: "العشار، قرب ساحة أم البروم",
    lines: [
      { sku: "AUD-AIRPRO-WHT", quantity: 1 },
      { sku: "ACC-CHG65", quantity: 2 },
    ],
  },
  {
    number: "DMO-1013",
    status: "processing",
    daysAgo: 1,
    customer: null,
    customerName: "سجى الطائي",
    governorate: "Najaf",
    addressLine1: "حي الأمير، محلة 308",
    lines: [{ sku: "HOM-KETTLE", quantity: 1 }],
  },
  {
    number: "DMO-1014",
    status: "new",
    daysAgo: 1,
    customer: 0,
    customerName: "زينب الجبوري",
    governorate: "Baghdad",
    addressLine1: "الكرادة، شارع 62",
    lines: [{ sku: "APP-SHIRT-XL", quantity: 2 }],
  },
  {
    number: "DMO-1015",
    status: "new",
    daysAgo: 0,
    customer: null,
    customerName: "كرار الموسوي",
    governorate: "Karbala",
    addressLine1: "حي المعلمين، شارع 3",
    lines: [{ sku: "WCH-FIT3-SIL", quantity: 1 }],
  },
];

export interface DemoSeedSummary {
  merchantId: string;
  storeId: string;
  storeSlug: string;
  categories: number;
  products: number;
  variants: number;
  orders: number;
  ledgerEntries: number;
  customers: number;
  coupons: number;
  deliveryRates: number;
}

export async function seedDemoData(): Promise<DemoSeedSummary> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TENANT_TABLES} CASCADE`);

  const plan = await prisma.plan.findUnique({
    where: { code: DEMO_PLAN_CODE },
    select: { id: true, code: true, commissionBps: true },
  });
  if (!plan)
    throw new Error(
      `Refusing to seed: plan "${DEMO_PLAN_CODE}" is missing — run pnpm phase1:db:migrate first.`
    );

  const merchant = await prisma.merchant.create({
    data: {
      email: DEMO_MERCHANT_EMAIL,
      passwordHash: await createPasswordHash(DEMO_MERCHANT_PASSWORD),
      businessName: DEMO_BUSINESS_NAME,
      isActive: true,
      approvalStatus: "approved",
    },
    select: { id: true },
  });
  // A paid plan, so commission, entitlement limits and the upgrade path are all
  // visible instead of sitting at the free-plan defaults.
  await prisma.merchantSubscription.create({
    data: { merchantId: merchant.id, planId: plan.id, status: "active", startedAt: daysAgo(60) },
  });

  const store = await createStoreFoundation({
    merchantId: merchant.id,
    name: DEMO_STORE_NAME,
    slug: DEMO_STORE_SLUG,
    defaultSubdomain: DEMO_STORE_SLUG,
  });
  // The demo merchant has been over his prices: five governorates on, the others off (ق-476).
  const off = { amountIqd: 0, isEnabled: false, isSuggested: false };
  await prisma.deliveryRate.updateMany({ where: { storeId: store.id }, data: off });
  for (const [governorate, amountIqd] of ENABLED_DELIVERY_RATES) {
    await prisma.deliveryRate.update({
      where: { storeId_governorate: { storeId: store.id, governorate } },
      data: { amountIqd, isEnabled: true },
    });
  }
  await prisma.notificationSettings.update({
    where: { storeId: store.id },
    // Enabled so the outbox actually queues; the demo provider is forced to the
    // null/skip path in notification-provider.ts, so nothing ever leaves the box.
    data: {
      isEnabled: true,
      configuration: {
        preferences: { orderCreated: true, orderStatusChanged: true, lowStock: true },
      },
    },
  });

  const shelf = await stockShelf(prisma, store.id, CATEGORY_TREE, PRODUCTS);

  const coupons = await Promise.all([
    prisma.coupon.create({
      data: {
        storeId: store.id,
        code: "WELCOME10",
        codeNormalized: "WELCOME10",
        kind: "percent",
        percentOff: 10,
        minSubtotalIqd: 50_000,
        maxUsesTotal: 100,
        maxUsesPerCustomer: 1,
        isActive: true,
        startsAt: daysAgo(45),
      },
      select: { id: true, code: true },
    }),
    prisma.coupon.create({
      data: {
        storeId: store.id,
        code: "FREESHIP",
        codeNormalized: "FREESHIP",
        kind: "free_shipping",
        minSubtotalIqd: 100_000,
        maxUsesPerCustomer: 2,
        isActive: true,
        startsAt: daysAgo(20),
      },
      select: { id: true, code: true },
    }),
  ]);
  const welcomeCoupon = coupons[0];

  // store_staff already holds only the operational four codes; the two overrides
  // show both effects at work (grants customers.view, removes inventory.update).
  const staff = await prisma.staff.create({
    data: {
      email: DEMO_STAFF_EMAIL,
      passwordHash: await createPasswordHash(DEMO_STAFF_PASSWORD),
      displayName: "سارة — موظفة المتجر",
      isActive: true,
    },
    select: { id: true },
  });
  const membership = await prisma.storeStaffMembership.create({
    data: { staffId: staff.id, storeId: store.id, roleCode: "store_staff", isActive: true },
    select: { id: true },
  });
  await prisma.staffMembershipPermissionOverride.createMany({
    data: [
      { membershipId: membership.id, permissionCode: "customers.view", effect: "allow" },
      { membershipId: membership.id, permissionCode: "inventory.update", effect: "deny" },
    ],
  });

  const customerPassword = await createPasswordHash(DEMO_CUSTOMER_PASSWORD);
  const customerSeeds = [
    {
      fullName: "زينب الجبوري",
      phone: "+9647701000001",
      email: "zainab.demo@codiq.iq",
      governorate: "Baghdad",
      city: "بغداد",
      address: "الكرادة، شارع 62، بناية 14",
    },
    {
      fullName: "أحمد الربيعي",
      phone: "+9647701000002",
      email: "ahmed.demo@codiq.iq",
      governorate: "Basra",
      city: "البصرة",
      address: "العشار، قرب ساحة أم البروم",
    },
  ];
  const customers: Awaited<ReturnType<typeof seatCustomer>>[] = [];
  for (const seed of customerSeeds)
    customers.push(await seatCustomer(prisma, store.id, seed, customerPassword));

  const rates = new Map(ENABLED_DELIVERY_RATES);
  const ledgerEntries = await placePastOrders(
    prisma,
    { id: store.id, plan, bySku: shelf.bySku, rates },
    ORDERS.map(({ customer, coupon, ...order }) => ({
      ...order,
      customerId: customer === null ? null : customers[customer].id,
      phone: customer === null ? "+9647701000009" : customers[customer].phone,
      coupon: coupon && { ...welcomeCoupon, percentOff: 10 },
    }))
  );

  return {
    merchantId: merchant.id,
    storeId: store.id,
    storeSlug: store.slug,
    categories: shelf.sections,
    products: PRODUCTS.length,
    variants: shelf.bySku.size,
    orders: ORDERS.length,
    ledgerEntries,
    customers: customers.length,
    coupons: coupons.length,
    deliveryRates: ENABLED_DELIVERY_RATES.length,
  };
}

/** CLI entry: both refusals first, then the rebuild. */
async function main() {
  assertDemoSeedTarget();
  const summary = await seedDemoData();
  console.log("[seed-demo] demo dataset rebuilt", JSON.stringify(summary, null, 2));
  console.log(
    `[seed-demo] merchant login: ${DEMO_MERCHANT_EMAIL} / ${DEMO_MERCHANT_PASSWORD} (store ${DEMO_STORE_SLUG})`
  );
  console.log(`[seed-demo] staff login:    ${DEMO_STAFF_EMAIL} / ${DEMO_STAFF_PASSWORD}`);
  console.log(
    `[seed-demo] database:       ${config.databaseUrl.replace(/:\/\/[^@]*@/, "://***@")}`
  );
}

// Only the direct `pnpm demo:seed` invocation runs the destructive path; importing
// this module (the integration suite does) is side-effect free.
const invokedDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  main()
    .catch((error) => {
      console.error(`[seed-demo] ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
