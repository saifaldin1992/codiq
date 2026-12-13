/**
 * Review batch 4, م-١ — the two limits on a staff member who runs the team (team.manage): what
 * he may hand out, and whom he may act on. The merchant holds every permission, so neither ever
 * limits him. Moved out of staff.service.ts when ideas study ع-3 gave a member a second source
 * of codes (the store's own role), which both limits now read.
 */
import { HttpError } from "../auth/auth.errors.js";
import { dbForStore } from "../db/tenant-router.js";
import {
  MEMBERSHIP_PERMISSION_SELECT,
  resolvePermissionSet,
  ROLE_PERMISSION_MATRIX,
  type PermissionCode,
  type StaffRoleCode,
  type StoreActorContext,
} from "../auth/staff-permissions.js";
import { LIVE } from "./soft-delete/constants.js";

/**
 * A staff member may not change his OWN role or overrides — he promoted himself to
 * store_manager — and may not grant, by role, by a store role's codes (`rolePermissions`, ع-3)
 * or by an allow override, a permission he does not hold himself.
 */
export function assertCanDelegate(
  context: Pick<StoreActorContext, "actor" | "permissions">,
  change: {
    membershipId?: string;
    roleCode?: unknown;
    rolePermissions?: readonly string[];
    allows?: readonly unknown[];
  }
) {
  if (context.actor.kind !== "staff") return;
  if (change.membershipId && change.membershipId === context.actor.membershipId)
    throw new HttpError(
      403,
      "CANNOT_CHANGE_OWN_MEMBERSHIP",
      "لا يغيّر الموظّف دوره ولا صلاحيّاته بنفسه — يطلب ذلك من التاجر."
    );
  const byRole = ROLE_PERMISSION_MATRIX[change.roleCode as StaffRoleCode] ?? [];
  const granted = [
    ...byRole,
    ...((change.rolePermissions ?? []) as PermissionCode[]),
    ...((change.allows ?? []) as PermissionCode[]),
  ];
  const beyond = granted.filter((code) => !context.permissions.has(code));
  if (beyond.length)
    throw new HttpError(
      403,
      "DELEGATION_EXCEEDS_OWN",
      `لا يمنح الموظّف صلاحيّة لا يملكها هو: ${Array.from(new Set(beyond)).join("، ")}.`
    );
}

/**
 * …and whom he may act on: a staff member running the team may not disable, remove or re-scope
 * a colleague who holds a permission he does not — he removed the store manager (batch 4, م-١).
 */
export async function assertMayActOn(
  context: Pick<StoreActorContext, "actor" | "permissions" | "store">,
  membershipId: string,
  // Review 3, ٤٨: restoring is acting on a REMOVED colleague — read past the trash, or a
  // staff member could bring back the manager the merchant had just removed.
  options: { removed?: boolean } = {}
) {
  if (context.actor.kind !== "staff") return;
  const db = await dbForStore(context.store.id);
  const target = await db.storeStaffMembership.findFirst({
    where: { id: membershipId, storeId: context.store.id, ...(options.removed ? {} : LIVE) },
    select: MEMBERSHIP_PERMISSION_SELECT,
  });
  if (!target) return; // the service answers 404 in its own words
  const held = resolvePermissionSet(target);
  if (Array.from(held).some((code) => !context.permissions.has(code)))
    throw new HttpError(
      403,
      "MEMBERSHIP_OUTRANKS_YOU",
      "هذا الزميل يملك صلاحيّات لا تملكها — يغيّر عضويّته التاجر."
    );
}
