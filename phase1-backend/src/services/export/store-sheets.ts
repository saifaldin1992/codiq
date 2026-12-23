/** ق-429 — how the store itself is run: its delivery, payment, couriers, hours, team and look. */
import { LIVE } from "../soft-delete/constants.js";
import type { CopySheet } from "./sheet-walk.js";

const deliveryRates: CopySheet = {
  file: "delivery_rates.csv",
  about: "أسعار التوصيل لكلّ محافظة ومدّته",
  header: ["governorate", "amount_iqd", "is_enabled", "min_days", "max_days"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.deliveryRate.findMany({
      where: { storeId },
      orderBy: { governorate: "asc" },
    });
    for (const row of rows)
      await line([row.governorate, row.amountIqd, row.isEnabled, row.minDays, row.maxDays]);
  },
};

const paymentMethods: CopySheet = {
  file: "payment_methods.csv",
  about: "طرق الدفع وأيّها مفعّل (بلا مفاتيح الربط)",
  header: ["code", "name", "is_enabled"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.paymentMethod.findMany({ where: { storeId }, orderBy: { code: "asc" } });
    for (const row of rows) await line([row.code, row.displayName, row.isEnabled]);
  },
};

const couriers: CopySheet = {
  file: "couriers.csv",
  about: "شركات التوصيل والمندوبون",
  header: ["name", "phone", "governorates"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeCourier.findMany({ where: { storeId }, orderBy: { name: "asc" } });
    for (const row of rows) await line([row.name, row.phone, row.governorates.join(" | ")]);
  },
};

const DETAILS = {
  name: true,
  slug: true,
  businessType: true,
  governorateKey: true,
  latitude: true,
  longitude: true,
  pickupEnabled: true,
  vacationMode: true,
  vacationMessage: true,
  hiddenDeliveryStages: true,
  createdAt: true,
  domain: { select: { hostname: true } },
  marketingSettings: true,
  notificationSettings: { select: { dailyDigestEnabled: true, dailyDigestHour: true } },
} as const;

const storeDetails: CopySheet = {
  file: "store.csv",
  about: "بطاقة المتجر: اسمه ورابطه ونشاطه وموقعه والاستلام والإجازة ورموز التتبّع الإعلانيّ",
  header: ["field", "value"],
  rows: async ({ db, storeId, line }) => {
    const store = await db.store.findUniqueOrThrow({ where: { id: storeId }, select: DETAILS });
    const { marketingSettings: pixels, notificationSettings: digest, ...own } = store;
    const { hiddenDeliveryStages, domain, ...plain } = own;
    for (const [field, value] of Object.entries(plain)) await line([field, value]);
    await line(["domain", domain?.hostname]);
    await line(["hiddenDeliveryStages", hiddenDeliveryStages.join(" | ")]);
    await line(["metaPixelId", pixels?.metaPixelId]);
    await line(["tiktokPixelId", pixels?.tiktokPixelId]);
    await line(["ga4MeasurementId", pixels?.ga4MeasurementId]);
    await line(["snapPixelId", pixels?.snapPixelId]);
    await line(["pixelsEnabled", pixels?.isEnabled ?? false]);
    await line(["dailyDigestEnabled", digest?.dailyDigestEnabled ?? false]);
    await line(["dailyDigestHour", digest?.dailyDigestHour]);
  },
};

/** A `time` column reads back as that hour on the first day of 1970, in UTC. */
const clock = (at: Date) => at.toISOString().slice(11, 16);
const openingHours: CopySheet = {
  file: "opening_hours.csv",
  about: "ساعات الدوام (اليوم ٠ هو الأحد)",
  header: ["weekday", "opens_at", "closes_at"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeOpeningHour.findMany({
      where: { storeId },
      orderBy: [{ weekday: "asc" }, { opensAt: "asc" }],
    });
    for (const row of rows) await line([row.weekday, clock(row.opensAt), clock(row.closesAt)]);
  },
};

const team: CopySheet = {
  file: "team.csv",
  about: "فريق المتجر ودور كلّ موظّف",
  header: ["name", "email", "role", "is_active", "joined_at"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeStaffMembership.findMany({
      where: { storeId, ...LIVE },
      orderBy: { createdAt: "asc" },
      include: {
        staff: { select: { displayName: true, email: true } },
        customRole: { select: { name: true } },
      },
    });
    for (const row of rows)
      await line([
        row.staff.displayName,
        row.staff.email,
        row.customRole?.name ?? row.roleCode,
        row.isActive,
        row.createdAt,
      ]);
  },
};

const roles: CopySheet = {
  file: "roles.csv",
  about: "الأدوار التي أنشأها المتجر وصلاحيّات كلّ دور",
  header: ["name", "permissions"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.storeRole.findMany({ where: { storeId }, orderBy: { name: "asc" } });
    for (const row of rows) await line([row.name, row.permissions.join(" | ")]);
  },
};

const reels: CopySheet = {
  file: "reels.csv",
  about: "مقاطع المتجر في السوق ومشاهداتها (الفيديو نفسه يُنزَّل من صفحته)",
  header: ["created_at", "caption", "product_sku", "status", "views", "likes"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.marketReel.findMany({
      where: { storeId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { product: { select: { sku: true } } },
    });
    for (const row of rows)
      await line([
        row.createdAt,
        row.caption,
        row.product?.sku,
        row.status,
        row.viewCount,
        row.likeCount,
      ]);
  },
};

export const STORE_SHEETS = [
  storeDetails,
  deliveryRates,
  paymentMethods,
  couriers,
  openingHours,
  team,
  roles,
  reels,
];
