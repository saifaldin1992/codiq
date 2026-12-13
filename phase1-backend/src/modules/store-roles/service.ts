/**
 * Ideas study ع-3 — the roles a store names itself («خدمة العملاء», «موظّف طلبات»): a name and a
 * set of permission codes, never team.manage. A staff member who holds one has exactly its codes,
 * then his own overrides (`resolvePermissionSet`). Handing one out is a change of role: his open
 * sessions end, as they do when store_staff becomes store_manager (D14-07). Editing a role's codes
 * takes effect on its members' next request, as an override does — the resolver reads the
 * database on every request.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { assertDemoWritable } from "../../demo/demo-mode.js";
import { LIVE } from "../../services/soft-delete/constants.js";

/** A store's roles are a short list the team screen shows in its role menu. */
const ROLE_LIMIT = 20;

const roleSelect = {
  id: true,
  name: true,
  permissions: true,
  _count: { select: { memberships: { where: LIVE } } },
} as const;

type RoleRow = Prisma.StoreRoleGetPayload<{ select: typeof roleSelect }>;
const rolePayload = (row: RoleRow) => ({
  id: row.id,
  name: row.name,
  permissions: [...row.permissions].sort(),
  memberCount: row._count.memberships,
});

function roleNotFound(): never {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "الدور غير موجود في هذا المتجر.");
}

function duplicateName(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    throw new HttpError(409, "STORE_ROLE_NAME_TAKEN", "يوجد دور بهذا الاسم في متجرك.");
  throw error;
}

export async function listStoreRoles(storeId: string) {
  const db = await dbForStore(storeId);
  const rows = await db.storeRole.findMany({
    where: { storeId },
    select: roleSelect,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: ROLE_LIMIT,
  });
  return rows.map(rolePayload);
}

/** The role's codes, for the delegation check before it is handed out or rewritten. */
export async function storeRoleCodes(storeId: string, roleId: string) {
  const db = await dbForStore(storeId);
  const role = await db.storeRole.findFirst({
    where: { id: roleId, storeId },
    select: { permissions: true },
  });
  return role ? role.permissions : roleNotFound();
}

export async function createStoreRole(
  storeId: string,
  input: { name: string; permissions: string[] }
) {
  const db = await dbForStoreWrite(storeId);
  if ((await db.storeRole.count({ where: { storeId } })) >= ROLE_LIMIT)
    throw new HttpError(
      409,
      "STORE_ROLE_LIMIT",
      `لمتجرك ${ROLE_LIMIT} دوراً، وهو الحدّ. احذف دوراً لا تستعمله أوّلاً.`
    );
  const row = await db.storeRole
    .create({ data: { storeId, ...input }, select: roleSelect })
    .catch(duplicateName);
  return rolePayload(row);
}

export async function updateStoreRole(
  storeId: string,
  roleId: string,
  change: { name?: string; permissions?: string[] }
) {
  const db = await dbForStoreWrite(storeId);
  return db.$transaction(async (tx) => {
    const moved = await tx.storeRole
      .updateMany({ where: { id: roleId, storeId }, data: change })
      .catch(duplicateName);
    if (!moved.count) roleNotFound();
    // What its members may do changed: their permission version moves, as an override's does.
    if (change.permissions)
      await tx.storeStaffMembership.updateMany({
        where: { storeId, customRoleId: roleId, ...LIVE },
        data: { permissionVersion: { increment: 1 } },
      });
    return rolePayload(
      await tx.storeRole.findUniqueOrThrow({ where: { id: roleId }, select: roleSelect })
    );
  });
}

/**
 * A role someone on the team holds is refused (409): the merchant moves them first, so nobody's
 * permissions change by surprise. A removed member who held it keeps no claim on it — he comes
 * back, if restored, as plain store_staff.
 */
export async function deleteStoreRole(storeId: string, roleId: string) {
  const db = await dbForStoreWrite(storeId);
  await db.$transaction(async (tx) => {
    const role = await tx.storeRole.findFirst({
      where: { id: roleId, storeId },
      select: roleSelect,
    });
    if (!role) roleNotFound();
    if (role._count.memberships)
      throw new HttpError(
        409,
        "STORE_ROLE_IN_USE",
        `يحمل هذا الدور ${role._count.memberships} من فريقك — انقلهم إلى دور آخر أوّلاً.`
      );
    await tx.storeStaffMembership.updateMany({
      where: { storeId, customRoleId: roleId },
      data: { customRoleId: null },
    });
    await tx.storeRole.delete({ where: { id: roleId } });
  });
}

/**
 * Hands the store role `roleId` to a member (on store_staff, the only built-in role it sits on),
 * or takes it back with null. A real change ends his open sessions (D14-07).
 */
export async function assignStoreRole(
  storeId: string,
  membershipId: string,
  roleId: string | null
) {
  const db = await dbForStoreWrite(storeId);
  const current = await db.storeStaffMembership.findFirst({
    where: { id: membershipId, storeId, ...LIVE },
    select: { roleCode: true, customRoleId: true, staff: { select: { email: true } } },
  });
  if (!current)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "العضوية غير موجودة في فريق هذا المتجر.");
  assertDemoWritable("demo_staff", current.staff.email);
  if (roleId !== null) await storeRoleCodes(storeId, roleId);
  const changed =
    current.customRoleId !== roleId || (roleId !== null && current.roleCode !== "store_staff");
  if (!changed) return;
  await db.$transaction(async (tx) => {
    await tx.storeStaffMembership.update({
      where: { id: membershipId },
      data: {
        customRoleId: roleId,
        ...(roleId !== null ? { roleCode: "store_staff" } : {}),
        permissionVersion: { increment: 1 },
      },
    });
    await tx.staffSession.updateMany({
      where: { membershipId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
