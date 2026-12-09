/**
 * Phase 32 (ق-270, ق-276) — the merchant's own team, above his stores.
 *
 * The owner is the merchant account and holds every merchant code. A MANAGER works in all the
 * merchant's stores with the full store permission set — the projection is computed on each
 * request, never copied into store memberships, so a store opened tomorrow is his tomorrow and a
 * removal ends it everywhere at once. An ACCOUNTANT reads the merchant's finance and opens no
 * store surface at all.
 *
 * A member signs in at any of the merchant's stores with his staff identity; his session names
 * the merchant membership instead of a store one (staff_sessions_one_membership). Every request
 * re-reads the membership, as D14-07 does for a store's: pausing or removing him takes effect on
 * his next request, not at his next sign-in.
 */
import { prisma } from "../db/prisma.js";
import { HttpError } from "./auth.errors.js";
import { staffSignIn } from "./staff-sign-in.js";
import { staffStoreDashboardPath } from "./redirects.js";
import { answerMerchantInvitation } from "./merchant-invitation.js";

export const MERCHANT_PERMISSION_CODES = [
  "merchant.stores.manage",
  "merchant.finance.view",
  "merchant.subscription.manage",
  "merchant.team.manage",
] as const;
export type MerchantPermissionCode = (typeof MERCHANT_PERMISSION_CODES)[number];

export const MERCHANT_ROLE_CODES = ["manager", "accountant"] as const;
type MerchantRoleCode = (typeof MERCHANT_ROLE_CODES)[number];

/**
 * ق-270. The subscription and the team stay the owner's: a manager who could hire or change the
 * plan would hold the business, not run its stores. Least privilege — widening is one line.
 */
const MERCHANT_ROLE_MATRIX: Record<MerchantRoleCode, readonly MerchantPermissionCode[]> = {
  manager: ["merchant.stores.manage"],
  accountant: ["merchant.finance.view"],
};

/** True when the role projects the full store permission set onto every store of the merchant. */
export const projectsStorePermissions = (roleCode: string) => roleCode === "manager";

const REVOKED = "عضويّتك في فريق التاجر موقوفة — تواصل مع صاحب المتجر.";

/**
 * The live membership a merchant-level session names, or 401. `merchantId` is the store's owner
 * when the caller works in a store — a manager of one merchant never opens another's store.
 */
export async function liveMerchantMember(
  membershipId: string,
  staffId: string,
  merchantId?: string
) {
  const membership = await prisma.merchantMembership.findFirst({
    where: {
      id: membershipId,
      staffId,
      deletedAt: null,
      ...(merchantId ? { merchantId } : {}),
    },
    select: {
      id: true,
      roleCode: true,
      isActive: true,
      merchantId: true,
      merchant: { select: { isActive: true } },
      staff: {
        select: {
          id: true,
          email: true,
          displayName: true,
          isActive: true,
          deletedAt: true,
          passwordSetByProvisionerAt: true,
        },
      },
    },
  });
  if (
    !membership ||
    !membership.isActive ||
    !membership.staff.isActive ||
    membership.staff.deletedAt
  )
    throw new HttpError(401, "STAFF_ACCESS_REVOKED", REVOKED);
  if (!membership.merchant.isActive)
    throw new HttpError(403, "MERCHANT_DISABLED", "حساب التاجر موقوف — تواصل مع إدارة المنصة.");
  return membership;
}

export function merchantPermissionsFor(roleCode: string): Set<MerchantPermissionCode> {
  return new Set(MERCHANT_ROLE_MATRIX[roleCode as MerchantRoleCode] ?? []);
}

/**
 * Sign-in: the merchant-level seat a staff identity holds at the merchant who owns `storeSlug`,
 * with the store the session will name. Null when he has none there.
 */
async function merchantSeatAt(staffId: string, storeSlug: string) {
  const store = await prisma.store.findFirst({
    where: { slug: storeSlug, isActive: true },
    select: { id: true, slug: true, merchantId: true },
  });
  if (!store) return null;
  const seat = await prisma.merchantMembership.findFirst({
    where: {
      staffId,
      merchantId: store.merchantId,
      isActive: true,
      deletedAt: null,
      merchant: { isActive: true },
    },
    select: { id: true, roleCode: true },
  });
  return seat ? { ...seat, storeId: store.id, storeSlug: store.slug } : null;
}

/**
 * Sign-in with a merchant seat. A manager enters with it even where he also holds a store seat
 * (it is the wider of the two); an accountant only where he holds none, and lands on finance.
 */
export async function merchantSeatSession(
  staff: { id: string; passwordSetByProvisionerAt: Date | null },
  door: { storeSlug: string; invitation?: "accept" | "decline" },
  hasStoreSeat: boolean
) {
  // ق-282: an invitation to this merchant's team is answered here, after his own password —
  // asked only where he has no store seat, or answered when he sends an answer.
  if (!hasStoreSeat || door.invitation) {
    const answered = await answerMerchantInvitation(staff.id, door.storeSlug, door.invitation);
    if (answered?.declined) return { declined: true as const };
  }
  const seat = await merchantSeatAt(staff.id, door.storeSlug);
  if (!seat || (seat.roleCode !== "manager" && hasStoreSeat)) return null;
  const store = { id: seat.storeId, slug: seat.storeSlug };
  const finance = `${staffStoreDashboardPath(seat.storeSlug)}/finance`;
  return staffSignIn(staff, store, {
    merchantMembershipId: seat.id,
    ...(seat.roleCode === "accountant" ? { landing: finance } : {}),
  });
}
