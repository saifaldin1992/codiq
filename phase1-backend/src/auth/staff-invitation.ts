/**
 * A store's INVITATION to an existing employee, answered at that store's sign-in
 * door — after his own password, which is the proof that the employee, not the
 * merchant who invited him, decides (ق-228's residual, closed).
 *
 *   · no answer yet → 409 STAFF_INVITATION_PENDING naming the store;
 *   · «decline»     → the invitation is removed, nobody is signed in;
 *   · «accept»      → the membership is switched on (spending the plan's staff
 *                     seat now) and the caller signs him in to it.
 */
import { prisma } from "../db/prisma.js";
import { dbForStoreWrite } from "../db/tenant-router.js";
import { assertWithinPlanLimit } from "../services/entitlement.service.js";
import { HttpError } from "./auth.errors.js";

type Answered =
  | { declined: true }
  | { declined: false; membership: { id: string; storeId: string; store: { slug: string } } };

export async function answerStaffInvitation(
  staffId: string,
  storeSlug: string,
  invitation: "accept" | "decline" | undefined
): Promise<Answered> {
  const pending = { isActive: false, invitedAt: { not: null }, deletedAt: null } as const;
  const store = await prisma.store.findFirst({
    where: { slug: storeSlug, isActive: true },
    select: { id: true, slug: true, name: true, merchantId: true },
  });
  // Store data goes through the tenant router (ق-254): the membership lives with its store.
  const db = store ? await dbForStoreWrite(store.id) : null;
  const invited =
    store && db
      ? await db.storeStaffMembership.findFirst({
          where: { staffId, storeId: store.id, ...pending },
          select: { id: true, roleCode: true },
        })
      : null;
  if (!store || !db || !invited)
    throw new HttpError(404, "STAFF_STORE_CONTEXT_NOT_FOUND", "ليس لك عضوية نشطة في هذا المتجر.");
  if (invitation === "decline") {
    await db.$transaction([
      db.staffMembershipPermissionOverride.deleteMany({ where: { membershipId: invited.id } }),
      db.storeStaffMembership.deleteMany({ where: { id: invited.id, ...pending } }),
    ]);
    return { declined: true };
  }
  if (invitation !== "accept") {
    const storeName = store.name;
    throw new HttpError(
      409,
      "STAFF_INVITATION_PENDING",
      `دعاك «${storeName}» للانضمام إلى فريقه. اقبل الدعوة لتدخل، أو ارفضها.`,
      { invitation: { storeName, roleCode: invited.roleCode } }
    );
  }
  await db.$transaction(async (tx) => {
    await assertWithinPlanLimit(tx, store.merchantId, "max_staff");
    const accepted = await tx.storeStaffMembership.updateMany({
      where: { id: invited.id, ...pending },
      data: { isActive: true, invitedAt: null, permissionVersion: { increment: 1 } },
    });
    if (accepted.count !== 1)
      throw new HttpError(409, "STAFF_INVITATION_GONE", "سُحبت هذه الدعوة — راجع صاحب المتجر.");
  });
  return {
    declined: false,
    membership: { id: invited.id, storeId: store.id, store: { slug: store.slug } },
  };
}
