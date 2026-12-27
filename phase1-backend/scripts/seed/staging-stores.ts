/**
 * ق-554 — the staging site's merchants: five, unlike each other on purpose (trade, governorate,
 * plan, place in the market), so each screen has a store that shows it. Every name, number and
 * address is made up. The mail goes to Resend's own test address, which accepts and delivers to
 * nobody, so a message sent on staging never bounces.
 */
import type { SeatedCustomer } from "./customers.js";
import type { ShelfProduct, ShelfSection, ShelfVariant } from "./shelf.js";

interface StagingOrder {
  status: string;
  daysAgo: number;
  /** Place in the store's customers. */
  customer: number;
  lines: [sku: string, quantity: number][];
  coupon?: true;
  courier?: true;
}
export interface StagingStore {
  slug: string;
  name: string;
  headline: string;
  ownerName: string;
  phone: string;
  businessType: string;
  /** The free month is what a newcomer gets; `pending` waits for the owner to accept it. */
  plan: "starter" | "growth" | "pro" | "free month";
  pending?: true;
  market: "unlisted" | "pending" | "listed";
  /** Proven who they are, as a store in the market must be within its 30 days. */
  verified?: true;
  place: { governorate: string; city: string; addressLine: string; at?: [number, number] };
  rates: Record<string, number>;
  /** The colour its pictures are drawn in. */
  hue: number;
  sections: ShelfSection[];
  products: ShelfProduct[];
  customers: (SeatedCustomer & { guest?: true })[];
  courier?: { name: string; phone: string };
  employee?: { name: string };
  orders: StagingOrder[];
}

export const mailOf = (label: string) => `delivered+${label}@resend.dev`;

/** One choice per name, all at one price: `CODE-1`, `CODE-2`… */
const choices = (sku: string, option: string, priceIqd: number, stock: Record<string, number>) =>
  Object.entries(stock).map(([name, stockQuantity], index): ShelfVariant => ({
    sku: `${sku}-${index + 1}`,
    name,
    priceIqd,
    stockQuantity,
    options: { [option]: name },
  }));
type Said = Pick<ShelfProduct, "sku" | "name" | "description" | "priceIqd" | "category">;
const product = (
  said: Said,
  marketCategoryId: number,
  stock: number | [option: string, stock: Record<string, number>]
): ShelfProduct => {
  const plain = { ...said, marketCategoryId, lowStockThreshold: 3 };
  if (typeof stock === "number") return { ...plain, stockQuantity: stock };
  const variants = choices(said.sku, stock[0], said.priceIqd, stock[1]);
  const stockQuantity = variants.reduce((sum, choice) => sum + choice.stockQuantity, 0);
  return { ...plain, stockQuantity, variants };
};
const sold = (
  status: string,
  daysAgo: number,
  customer: number,
  lines: StagingOrder["lines"],
  more: Pick<StagingOrder, "coupon" | "courier"> = {}
): StagingOrder => ({ status, daysAgo, customer, lines, ...more });

const zainab = {
  fullName: "زينب كاظم",
  phone: "+9647400000101",
  governorate: "Baghdad",
  city: "بغداد",
  address: "الكرادة، شارع 62، دار 14",
  landmark: "مقابل مدرسة الزهور",
};
const ahmed = {
  fullName: "أحمد سالم",
  phone: "+9647400000102",
  governorate: "Basra",
  city: "البصرة",
  address: "العشار، شارع الكويت، بناية 3",
};
const huda = {
  fullName: "هدى جاسم",
  phone: "+9647400000103",
  governorate: "Najaf",
  city: "النجف",
  address: "حي السلام، زقاق 8، دار 21",
  landmark: "خلف الصيدلية",
};

const CLOTHES: StagingStore = {
  slug: "demo-azya",
  name: "أزياء رواء",
  headline: "عباءات وفساتين تُشحن لكل العراق",
  ownerName: "رواء عباس",
  phone: "+9647400000001",
  businessType: "أزياء نسائية",
  plan: "growth",
  market: "listed",
  verified: true,
  place: { governorate: "Baghdad", city: "بغداد", addressLine: "المنصور، شارع 14 رمضان" },
  rates: { Baghdad: 5_000, Basra: 8_000, Najaf: 6_000, Karbala: 6_000, Erbil: 8_000 },
  hue: 330,
  sections: [
    { name: "نسائي", children: ["عباءات", "فساتين"] },
    { name: "رجالي", children: [] },
  ],
  products: [
    product(
      {
        sku: "AZ-ABAYA",
        name: "عباءة كتان مطرّزة",
        description: "كتان طبيعي وتطريز على الأكمام، خفيفة للصيف.",
        priceIqd: 72_000,
        category: "عباءات",
      },
      30,
      ["القياس", { "38": 7, "40": 6, "42": 5 }]
    ),
    product(
      {
        sku: "AZ-DRESS",
        name: "فستان سهرة طويل",
        description: "قماش ساتان ببطانة كاملة وحزام من القماش نفسه.",
        priceIqd: 95_000,
        category: "فساتين",
      },
      30,
      ["القياس", { صغير: 4, وسط: 6, كبير: 3 }]
    ),
    product(
      {
        sku: "AZ-SHAWL",
        name: "شال حرير سادة",
        description: "سبعون في مئة وثمانين سنتيمتراً، وثلاثة ألوان ثابتة.",
        priceIqd: 18_000,
        category: "نسائي",
      },
      30,
      ["اللون", { أبيض: 12, أسود: 15, كحلي: 9 }]
    ),
    product(
      {
        sku: "AZ-SHIRT",
        name: "قميص قطن رجالي",
        description: "قطن كامل بقصّة مريحة للدوام.",
        priceIqd: 28_000,
        category: "رجالي",
      },
      26,
      ["القياس", { وسط: 14, كبير: 11, "كبير جداً": 6 }]
    ),
    product(
      {
        sku: "AZ-JACKET",
        name: "جاكيت شتوي مبطّن",
        description: "يقاوم الماء، وبطانته حراريّة خفيفة.",
        priceIqd: 96_000,
        category: "رجالي",
      },
      26,
      2
    ),
  ],
  customers: [zainab, ahmed, { ...huda, guest: true }],
  courier: { name: "أبو حسين", phone: "07400000201" },
  employee: { name: "سارة كريم" },
  orders: [
    sold("completed", 41, 0, [["AZ-ABAYA-1", 1]], { courier: true }),
    sold("completed", 33, 1, [["AZ-SHIRT-2", 2]], { courier: true }),
    sold("completed", 27, 0, [["AZ-DRESS-2", 1]], { courier: true, coupon: true }),
    sold("cancelled", 22, 2, [["AZ-SHAWL-1", 1]]),
    sold(
      "completed",
      16,
      2,
      [
        ["AZ-SHAWL-2", 2],
        ["AZ-ABAYA-2", 1],
      ],
      { courier: true }
    ),
    sold("returned", 11, 1, [["AZ-SHIRT-1", 1]], { courier: true }),
    sold("out_for_delivery", 3, 0, [["AZ-DRESS-1", 1]], { courier: true }),
    sold("preparation", 2, 1, [["AZ-JACKET", 1]]),
    sold("processing", 1, 2, [["AZ-ABAYA-3", 1]]),
    sold("new", 0, 0, [["AZ-SHAWL-3", 3]]),
    sold("new", 0, 1, [["AZ-SHIRT-3", 1]]),
  ],
};

const ELECTRONICS: StagingStore = {
  slug: "demo-tech",
  name: "نور للإلكترونيات",
  headline: "هواتف وإكسسوارات بضمان سنة",
  ownerName: "نور حميد",
  phone: "+9647400000002",
  businessType: "إلكترونيات وهواتف",
  plan: "pro",
  market: "listed",
  verified: true,
  place: { governorate: "Basra", city: "البصرة", addressLine: "شارع الجزائر، عمارة النور" },
  rates: { Basra: 4_000, Baghdad: 7_000, "Dhi Qar": 6_000, Maysan: 6_000 },
  hue: 215,
  sections: [
    { name: "هواتف", children: [] },
    { name: "إكسسوارات", children: ["سماعات"] },
  ],
  products: [
    product(
      {
        sku: "NT-PHONE",
        name: "هاتف نوفا 12",
        description: "شاشة 6.7 بوصة وبطاريّة تكفي يومين.",
        priceIqd: 420_000,
        category: "هواتف",
      },
      19,
      ["السعة", { "128 غيغا": 8, "256 غيغا": 5 }]
    ),
    product(
      {
        sku: "NT-BUDS",
        name: "سماعة أذن لاسلكيّة",
        description: "عزل للضوضاء وعلبة شحن تكفي 28 ساعة.",
        priceIqd: 85_000,
        category: "سماعات",
      },
      18,
      ["اللون", { أبيض: 10, أسود: 9 }]
    ),
    product(
      {
        sku: "NT-CHARGER",
        name: "شاحن سريع بثلاثة منافذ",
        description: "يشحن الهاتف والحاسبة معاً.",
        priceIqd: 32_000,
        category: "إكسسوارات",
      },
      18,
      40
    ),
    product(
      {
        sku: "NT-CASE",
        name: "حافظة هاتف شفّافة",
        description: "تحمي الزوايا ولا تصفرّ.",
        priceIqd: 9_000,
        category: "إكسسوارات",
      },
      18,
      65
    ),
  ],
  customers: [ahmed, zainab],
  courier: { name: "علي ماجد", phone: "07400000202" },
  orders: [
    sold("completed", 38, 0, [["NT-PHONE-1", 1]], { courier: true }),
    sold("completed", 25, 1, [["NT-BUDS-2", 1]], { courier: true }),
    sold("completed", 14, 0, [["NT-CASE", 3]], { courier: true }),
    sold("rejected", 9, 1, [["NT-PHONE-2", 1]]),
    sold("out_for_delivery", 4, 1, [["NT-CHARGER", 1]], { courier: true }),
    sold("processing", 1, 0, [
      ["NT-PHONE-2", 1],
      ["NT-CASE", 1],
    ]),
    sold("new", 0, 1, [["NT-BUDS-1", 1]]),
  ],
};

const PANTRY: StagingStore = {
  slug: "demo-mouna",
  name: "بيت المونة",
  headline: "تمر وعسل وبهارات من أهلها",
  ownerName: "حسن علوان",
  phone: "+9647400000003",
  businessType: "أطعمة ومشروبات",
  plan: "starter",
  market: "pending",
  place: {
    governorate: "Najaf",
    city: "النجف",
    addressLine: "السوق الكبير، مدخل الساعة",
    at: [31.996, 44.314],
  },
  rates: { Najaf: 2_000, Karbala: 4_000, Baghdad: 6_000 },
  hue: 38,
  sections: [
    { name: "تمور وعسل", children: [] },
    { name: "بهارات", children: [] },
  ],
  products: [
    product(
      {
        sku: "BM-DATES",
        name: "تمر برحي",
        description: "محصول الموسم، علبة كيلوغرام.",
        priceIqd: 8_000,
        category: "تمور وعسل",
      },
      9,
      80
    ),
    product(
      {
        sku: "BM-HONEY",
        name: "عسل جبلي",
        description: "من مناحل السليمانيّة، بلا سكّر مضاف.",
        priceIqd: 45_000,
        category: "تمور وعسل",
      },
      9,
      ["النوع", { سدر: 12, زهور: 7 }]
    ),
    product(
      {
        sku: "BM-SPICE",
        name: "بهارات دولمة",
        description: "خلطة البيت، تُطحن يوم الطلب.",
        priceIqd: 5_000,
        category: "بهارات",
      },
      9,
      120
    ),
  ],
  customers: [huda, { ...zainab, guest: true }],
  orders: [
    sold("completed", 19, 0, [
      ["BM-DATES", 2],
      ["BM-SPICE", 3],
    ]),
    sold("completed", 8, 1, [["BM-HONEY-2", 1]]),
    sold("preparation", 1, 0, [["BM-SPICE", 5]]),
    sold("new", 0, 1, [["BM-DATES", 4]]),
  ],
};

const FIRST_DAY: StagingStore = {
  slug: "demo-hadaya",
  name: "ركن الهدايا",
  headline: "هديّة مغلّفة وبطاقة باسمك",
  ownerName: "مريم فاضل",
  phone: "+9647400000004",
  businessType: "ألعاب وهدايا",
  plan: "free month",
  market: "unlisted",
  place: { governorate: "Erbil", city: "أربيل", addressLine: "عنكاوا، الشارع الرئيسي" },
  rates: { Erbil: 3_000 },
  hue: 275,
  sections: [{ name: "هدايا", children: [] }],
  products: [
    product(
      {
        sku: "RH-CANDLE",
        name: "شمعة معطّرة",
        description: "رائحة العود، تشتعل أربعين ساعة.",
        priceIqd: 12_000,
        category: "هدايا",
      },
      13,
      25
    ),
  ],
  customers: [],
  orders: [],
};

const WAITING: StagingStore = {
  ...FIRST_DAY,
  slug: "demo-kutub",
  name: "دار الكتب",
  headline: "روايات وكتب مدرسيّة",
  ownerName: "يوسف نعمة",
  phone: "+9647400000005",
  businessType: "كتب وقرطاسية",
  pending: true,
  place: { governorate: "Nineveh", city: "الموصل", addressLine: "شارع النجفي" },
  rates: { Nineveh: 3_000 },
  sections: [],
  products: [],
};

export const STAGING_STORES = [CLOTHES, ELECTRONICS, PANTRY, FIRST_DAY, WAITING];
