/**
 * Ideas study ت-2 — the customer groups a merchant keeps by hand (VIP, wholesale, …): create,
 * rename and delete a group, and put customers in or take them out. Membership is the store's
 * own customers only — the database's composite keys refuse anything else, and this file checks
 * first so the merchant gets a sentence rather than a constraint name.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";

/** A store's groups are a short list the directory shows as chips, never a growing table. */
const GROUP_LIMIT = 50;

function notFound(): never {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "المجموعة غير موجودة في هذا المتجر.");
}

function duplicateName(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    throw new HttpError(409, "CUSTOMER_GROUP_NAME_TAKEN", "توجد مجموعة بهذا الاسم في متجرك.");
  throw error;
}

export async function listCustomerGroups(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.customerGroup.findMany({
    where: { storeId },
    select: { id: true, name: true, _count: { select: { members: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: GROUP_LIMIT,
  });
  return rows.map((row) => ({ id: row.id, name: row.name, memberCount: row._count.members }));
}

export async function createCustomerGroup(storeId: string, name: string) {
  const db = await dbForStoreWrite(storeId);
  if ((await db.customerGroup.count({ where: { storeId } })) >= GROUP_LIMIT)
    throw new HttpError(
      409,
      "CUSTOMER_GROUP_LIMIT",
      `لمتجرك ${GROUP_LIMIT} مجموعة، وهو الحدّ. احذف مجموعة لا تستعملها أوّلاً.`
    );
  const group = await db.customerGroup
    .create({ data: { storeId, name }, select: { id: true, name: true } })
    .catch(duplicateName);
  return { ...group, memberCount: 0 };
}

export async function renameCustomerGroup(storeId: string, groupId: string, name: string) {
  const db = await dbForStoreWrite(storeId);
  const changed = await db.customerGroup
    .updateMany({ where: { id: groupId, storeId }, data: { name } })
    .catch(duplicateName);
  if (!changed.count) notFound();
  return { id: groupId, name };
}

function groupInUse(): never {
  throw new HttpError(
    409,
    "CUSTOMER_GROUP_IN_USE",
    "كوبون مخصّص لهذه المجموعة. افتحه لكل الزبائن أو احذفه أوّلاً."
  );
}

/**
 * Deleting a group takes its memberships with it; the customers themselves are untouched.
 *
 * A live coupon kept for the group stops the delete: dropping the group would silently open the
 * coupon to every customer. A TRASHED coupon does not — it loses the group, and is marked to come
 * back paused, so restoring it never hands everyone a discount meant for a few. A coupon that
 * takes the group between the check and the delete meets coupons_customer_group_fk (RESTRICT).
 */
export async function deleteCustomerGroup(storeId: string, groupId: string) {
  const db = await dbForStoreWrite(storeId);
  await db
    .$transaction(async (tx) => {
      const kept = { storeId, customerGroupId: groupId };
      if (await tx.coupon.count({ where: { ...kept, deletedAt: null } })) groupInUse();
      await tx.coupon.updateMany({
        where: { ...kept, deletedAt: { not: null } },
        data: { customerGroupId: null, deletedWasActive: false },
      });
      const gone = await tx.customerGroup.deleteMany({ where: { id: groupId, storeId } });
      if (!gone.count) notFound();
    })
    .catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")
        groupInUse();
      throw error;
    });
}

export async function setGroupMembers(
  storeId: string,
  groupId: string,
  change: { add: string[]; remove: string[] }
) {
  const db = await dbForStoreWrite(storeId);
  const group = await db.customerGroup.findFirst({
    where: { id: groupId, storeId },
    select: { id: true },
  });
  if (!group) notFound();
  const add = Array.from(new Set(change.add));
  if (add.length) {
    const own = await db.customer.count({ where: { storeId, id: { in: add } } });
    if (own !== add.length)
      throw new HttpError(422, "VALIDATION_FAILED", "بعض الزبائن ليسوا من زبائن هذا المتجر.");
  }
  await db.$transaction([
    db.customerGroupMember.createMany({
      data: add.map((customerId) => ({ groupId, customerId, storeId })),
      skipDuplicates: true,
    }),
    db.customerGroupMember.deleteMany({
      where: { groupId, storeId, customerId: { in: change.remove } },
    }),
  ]);
  const memberCount = await db.customerGroupMember.count({ where: { groupId, storeId } });
  return { id: groupId, memberCount };
}
