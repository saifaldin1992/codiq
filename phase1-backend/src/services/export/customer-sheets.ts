/** ق-429 — what the store keeps about its customers beside their names: customers.csv has those. */
import { eachCustomerPage, eachPage, type CopySheet } from "./sheet-walk.js";

const addresses: CopySheet = {
  file: "customer_addresses.csv",
  about: "عناوين الزبائن المحفوظة",
  header: [
    "customer_name",
    "customer_phone",
    "recipient_name",
    "recipient_phone",
    "governorate",
    "city",
    "full_address",
    "is_default",
    "created_at",
    "landmark",
  ],
  rows: (reading) =>
    eachCustomerPage(reading, async (ids, who) => {
      const rows = await reading.db.customerAddress.findMany({
        where: { storeId: reading.storeId, customerId: { in: ids } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      for (const row of rows)
        await reading.line([
          ...who(row.customerId),
          row.recipientName,
          row.phoneContactNormalized,
          row.governorate,
          row.city,
          row.fullAddress,
          row.isDefault,
          row.createdAt,
          row.landmark,
        ]);
    }),
};

const MEMBERS = 500;
const groups: CopySheet = {
  file: "customer_groups.csv",
  about: "مجموعات الزبائن ومن في كلّ مجموعة (المجموعة الفارغة سطر بلا زبون)",
  header: ["group", "customer_name", "customer_phone"],
  rows: async ({ db, storeId, line }) => {
    const rows = await db.customerGroup.findMany({
      where: { storeId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, _count: { select: { members: true } } },
    });
    for (const group of rows) {
      if (!group._count.members) await line([group.name, "", ""]);
      await eachPage(
        MEMBERS,
        (after) =>
          db.customerGroupMember.findMany({
            where: { storeId, groupId: group.id, ...(after ? { customerId: { gt: after } } : {}) },
            orderBy: { customerId: "asc" },
            take: MEMBERS,
            select: { customerId: true, customer: { select: { fullName: true, phone: true } } },
          }),
        (member) => member.customerId,
        async (page) => {
          for (const { customer } of page)
            await line([group.name, customer.fullName, customer.phone]);
        }
      );
    }
  },
};

const wishlist: CopySheet = {
  file: "wishlist.csv",
  about: "المفضّلة: ما ينتظره كلّ زبون",
  header: ["customer_name", "customer_phone", "product_sku", "variant_sku", "notify", "created_at"],
  rows: (reading) =>
    eachCustomerPage(reading, async (ids, who) => {
      const rows = await reading.db.wishlistItem.findMany({
        where: { storeId: reading.storeId, customerId: { in: ids } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { product: { select: { sku: true } }, variant: { select: { sku: true } } },
      });
      for (const row of rows)
        await reading.line([
          ...who(row.customerId),
          row.product.sku,
          row.variant.sku,
          row.notifyOnRestock,
          row.createdAt,
        ]);
    }),
};

export const CUSTOMER_SHEETS = [addresses, groups, wishlist];
