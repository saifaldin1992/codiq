/**
 * codiq phase 14 — store team management (D14-05: direct creation with a temporary
 * password; email invitations stay out of scope until the notification phase).
 * Every mutation runs against a server-resolved storeId; membership disable and role
 * changes revoke the affected staff sessions immediately (D14-07).
 */
import { storeFeatureStopped } from "./entitlement/switches.js";
import { prisma } from "../db/prisma.js";
import { dbForStore } from "../db/tenant-router.js";
import { mailStaffInvitation } from "./staff-invitation-mail.js";
import { HttpError } from "../auth/auth.errors.js";
import { createPasswordHash, normalizeEmail } from "../auth/identity.js";
import { assertDemoWritable } from "../demo/demo-mode.js";
import {
  assertPermissionCode,
  assertStaffRoleCode,
  resolvePermissionSet,
  PERMISSION_CODES,
} from "../auth/staff-permissions.js";
import { assertWithinPlanLimit } from "./entitlement.service.js";
import type { AuditActor } from "./soft-delete/audit-log.service.js";
import { LIVE } from "./soft-delete/constants.js";
import { restore, softDelete } from "./soft-delete/soft-delete.service.js";

const membershipSelect = {
  id: true,
  roleCode: true,
  isActive: true,
  permissionVersion: true,
  invitedAt: true,
  createdAt: true,
  staff: { select: { id: true, email: true, displayName: true, isActive: true } },
  permissionOverrides: {
    select: { permissionCode: true, effect: true },
    orderBy: { permissionCode: "asc" as const },
  },
  customRole: { select: { id: true, name: true, permissions: true } },
} as const;

function membershipPayload(
  membership: {
    id: string;
    roleCode: string;
    isActive: boolean;
    permissionVersion: number;
    invitedAt?: Date | null;
    createdAt: Date;
    staff: { id: string; email: string; displayName: string; isActive: boolean };
    permissionOverrides: { permissionCode: string; effect: string }[];
    customRole: { id: string; name: string; permissions: string[] } | null;
  },
  rolesStopped: boolean
) {
  return {
    id: membership.id,
    roleCode: membership.roleCode,
    isActive: membership.isActive,
    /** An invitation the employee has not accepted yet — inactive until he does. */
    invitationPending: Boolean(membership.invitedAt),
    permissionVersion: membership.permissionVersion,
    createdAt: membership.createdAt,
    staff: membership.staff,
    overrides: membership.permissionOverrides,
    // Ideas study ع-3: the store's own role, when he holds one, by id and name.
    customRole: membership.customRole && {
      id: membership.customRole.id,
      name: membership.customRole.name,
    },
    permissions: Array.from(resolvePermissionSet(membership, rolesStopped)).sort(),
  };
}

/** One member, with what his role opens on the plan of today (ق-511). */
const memberNow = async (storeId: string, membership: Parameters<typeof membershipPayload>[0]) =>
  membershipPayload(
    membership,
    membership.customRole !== null && (await storeFeatureStopped(storeId, "custom_roles"))
  );

/** One live member of the store's team as the team screen shows him (ع-3 answers with it). */
export async function storeMembership(storeId: string, membershipId: string) {
  const db = await dbForStore(storeId);
  const membership = await db.storeStaffMembership.findFirst({
    where: { id: membershipId, storeId, ...LIVE },
    select: membershipSelect,
  });
  if (!membership)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "العضوية غير موجودة في فريق هذا المتجر.");
  return memberNow(storeId, membership);
}

/**
 * Ideas study ل-3 (ق-297): «المتّصل الآن». A member is online when one of his live sessions was
 * seen within this window. Sessions are stamped at most once a minute while in use
 * (session.service.ts), so five minutes tolerates a few quiet minutes without calling a person
 * who closed the tab an hour ago «online». The team list is behind `team.manage`, which only the
 * owner and the store manager hold — that route IS the visibility rule.
 */
const ONLINE_WINDOW_MS = 5 * 60_000;

export async function listStoreTeam(storeId: string, now = new Date()) {
  const memberships = await prisma.storeStaffMembership.findMany({
    where: { storeId, ...LIVE },
    select: membershipSelect,
    orderBy: { createdAt: "asc" },
  });
  const seen = await prisma.staffSession.groupBy({
    by: ["membershipId"],
    where: {
      storeId,
      membershipId: { in: memberships.map((m) => m.id) },
      revokedAt: null,
      expiresAt: { gt: now },
    },
    _max: { lastSeenAt: true },
  });
  const rolesStopped = await storeFeatureStopped(storeId, "custom_roles");
  const lastSeen = new Map(seen.map((row) => [row.membershipId, row._max.lastSeenAt]));
  return memberships.map((membership) => {
    const lastSeenAt = lastSeen.get(membership.id) ?? null;
    const online = !!lastSeenAt && now.valueOf() - lastSeenAt.valueOf() <= ONLINE_WINDOW_MS;
    return { ...membershipPayload(membership, rolesStopped), online, lastSeenAt };
  });
}

/**
 * PG-2: «إيقاف» (isActive = false, still on the roster) and «إزالة من الفريق»
 * (trash bin, off the roster) are now two different acts — plan §1.و
 * exception 6. What is deleted is the MEMBERSHIP, never the Staff identity: a
 * store does not get to delete a human being who may work in other stores.
 *
 * The new guard refuses to remove the LAST membership that can still manage the
 * team; the removal revokes that membership's sessions immediately (D14-07) and
 * bumps permissionVersion, exactly like a disable.
 */
export async function removeStoreMembership(
  storeId: string,
  membershipId: string,
  actor: AuditActor
) {
  return softDelete("staff_membership", storeId, membershipId, actor);
}

/** Overrides come back with the membership; SESSIONS never do — the person signs in again. */
export async function restoreStoreMembership(
  storeId: string,
  membershipId: string,
  actor: AuditActor
) {
  return restore("staff_membership", storeId, membershipId, actor);
}

/**
 * 19-ج: the HTTP edge parses these three bodies through `team.schema.ts`, whose
 * role and permission enums are DERIVED from staff-permissions.ts — the same
 * list the `staff_membership_permission_overrides_code` CHECK enforces. The
 * guards below stay: they are what answers when this function is called from
 * anywhere but that route, and `displayName` is genuinely conditional — a second
 * membership for an existing staff identity needs neither it nor a password
 * (D14-06), and only the database knows which case this is.
 */
export async function createStoreStaff(
  storeId: string,
  input: {
    email: unknown;
    displayName?: unknown;
    temporaryPassword?: unknown;
    roleCode: unknown;
    linkExisting?: unknown;
  }
) {
  const email = normalizeEmail(input.email);
  const roleCode = assertStaffRoleCode(input.roleCode);
  // Phase 16: team size is a plan entitlement across the merchant's stores.
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { merchantId: true },
  });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  await assertWithinPlanLimit(prisma, store.merchantId, "max_staff");
  // ق-227: the LIVING only. An identity whose last membership was removed has
  // released its address, and a new employee typing the same one is a NEW person
  // — with his own password, his own display name, and none of the departed
  // employee's memberships.
  const existingStaff = await prisma.staff.findFirst({
    where: { email, deletedAt: null },
    select: { id: true, isActive: true, displayName: true },
  });

  if (existingStaff) {
    /**
     * ق-228 — AN EXISTING IDENTITY IS ATTACHED ONLY WHEN THE MERCHANT SAYS SO.
     *
     * D14-06 allowed a second membership for an existing staff identity, and the
     * route did it SILENTLY: type any address that already belongs to a store
     * employee anywhere on the platform, and that person becomes an employee of
     * YOUR store — with a role you chose — without his knowledge, without his
     * consent, and without him typing a password. He signs in with the
     * credentials he already has and finds a second shop attached to his
     * account; the shop that attached him reads nothing of his other stores, but
     * he now works in it. Whoever plants an address FIRST wins the identity.
     *
     * The linking itself is legitimate — one person genuinely does work in two
     * shops, and the platform is right to model that with one identity. What was
     * missing is the merchant SAYING he means it. So: refused unless
     * `linkExisting` is true, and in that branch no password is accepted (his
     * password is his; it was never replaceable through this route, and now the
     * shape of the call says so).
     *
     * Residual, and deliberately accepted for now: a merchant with `team.manage`
     * can still learn whether an address belongs to a staff identity somewhere by
     * reading which refusal he gets. That is a far smaller harm than silent
     * attachment, and the invitation flow that removes it needs a channel the
     * shop's employees actually have — a WhatsApp OTP rather than email, which is
     * D-12's expansion and not this fix's scope.
     */
    if (input.linkExisting !== true) {
      throw new HttpError(
        409,
        "STAFF_EMAIL_ALREADY_REGISTERED",
        "هذا البريد مسجَّل لموظّف على المنصّة. إن كان الشخص نفسه فأكّد ربطه بمتجرك — سيدخل بكلمة مروره هو، ولن تتغيّر."
      );
    }
    // The stored password is never replaced through the team endpoint, and this
    // branch does not even read one: sending it would be a merchant trying to set
    // another shop's employee's credentials.
    // CONSENT: this is an INVITATION — switched off with `invitedAt` set, mailed to
    // him, and turned on only by HIM at this store's sign-in (auth/staff-invitation.ts).
    const membership = await prisma.$transaction(async (tx) => {
      await assertWithinPlanLimit(tx, store.merchantId, "max_staff");
      const created = await tx.storeStaffMembership.create({
        data: {
          staffId: existingStaff.id,
          storeId,
          roleCode,
          isActive: false,
          invitedAt: new Date(),
        },
        select: membershipSelect,
      });
      await mailStaffInvitation(tx, { storeId, membershipId: created.id, email, roleCode });
      return created;
    });
    return { created: "invitation" as const, membership: await memberNow(storeId, membership) };
  }

  if (typeof input.displayName !== "string" || input.displayName.trim().length < 2) {
    throw new HttpError(400, "INVALID_DISPLAY_NAME", "اسم العرض حرفان على الأقل.");
  }
  const passwordHash = await createPasswordHash(input.temporaryPassword);
  const membership = await prisma.$transaction(async (tx) => {
    // Batch 4, ت-٤: the check above refuses early; this one, under the merchant's lock, is the
    // one that holds when five invitations arrive together.
    await assertWithinPlanLimit(tx, store.merchantId, "max_staff");
    // Audit 14-ب: the merchant typed this password, so it is provisional until
    // the employee replaces it (staff counterpart of ق-218).
    const staff = await tx.staff.create({
      data: {
        email,
        passwordHash,
        displayName: (input.displayName as string).trim(),
        passwordSetByProvisionerAt: new Date(),
      },
      select: { id: true },
    });
    return tx.storeStaffMembership.create({
      data: { staffId: staff.id, storeId, roleCode },
      select: membershipSelect,
    });
  });
  return { created: "staff" as const, membership: await memberNow(storeId, membership) };
}

async function requireMembershipInStore(storeId: string, membershipId: string) {
  const membership = await prisma.storeStaffMembership.findFirst({
    where: { id: membershipId, storeId, ...LIVE },
    select: {
      id: true,
      roleCode: true,
      isActive: true,
      invitedAt: true,
      staff: { select: { email: true } },
    },
  });
  if (!membership)
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "العضوية غير موجودة في فريق هذا المتجر.");
  return membership;
}

export async function updateStoreMembership(
  storeId: string,
  membershipId: string,
  input: { roleCode?: unknown; isActive?: unknown }
) {
  const current = await requireMembershipInStore(storeId, membershipId);
  // P27-7: disabling this membership revokes its sessions immediately (D14-07),
  // which would kill the demo staff login documented for prospects until the
  // nightly reseed. The seeded member is refused; members the visitor adds are not.
  assertDemoWritable("demo_staff", current.staff.email);
  const nextRole = input.roleCode === undefined ? undefined : assertStaffRoleCode(input.roleCode);
  const nextActive = input.isActive === undefined ? undefined : input.isActive === true;
  if (nextRole === undefined && nextActive === undefined) {
    throw new HttpError(400, "EMPTY_MEMBERSHIP_UPDATE", "أرسل الدور أو الحالة.");
  }
  // Only the invited employee can turn an invitation on — by accepting it.
  if (current.invitedAt && nextActive === true) {
    throw new HttpError(
      409,
      "STAFF_INVITATION_PENDING",
      "هذه دعوة لم يقبلها الموظّف بعد — تُفعَّل حين يقبلها بنفسه عند تسجيل دخوله إلى متجرك."
    );
  }
  const roleChanged = nextRole !== undefined && nextRole !== current.roleCode;
  const activeChanged = nextActive !== undefined && nextActive !== current.isActive;

  const membership = await prisma.$transaction(async (tx) => {
    if (activeChanged && nextActive === true) {
      // Audit 16-ب: re-activating a suspended member adds a seat exactly like
      // inviting one does, so it spends the same `max_staff` quota. Without this
      // the limit was bypassed from the team screen: suspend, invite, reactivate.
      const store = await tx.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { merchantId: true },
      });
      await assertWithinPlanLimit(tx, store.merchantId, "max_staff");
    }
    const updated = await tx.storeStaffMembership.update({
      where: { id: membershipId },
      data: {
        // ع-3: a store role sits on store_staff only, so changing the built-in role drops it.
        ...(nextRole !== undefined ? { roleCode: nextRole } : {}),
        ...(roleChanged ? { customRoleId: null } : {}),
        // ق-559: a seat the plan had put away is his to give to whom he wants, within its room.
        ...(nextActive !== undefined ? { isActive: nextActive, planHiddenAt: null } : {}),
        ...(roleChanged || activeChanged ? { permissionVersion: { increment: 1 } } : {}),
      },
      select: membershipSelect,
    });
    if (roleChanged || (activeChanged && nextActive === false)) {
      // D14-07: the change takes effect immediately — open sessions on this membership die now.
      await tx.staffSession.updateMany({
        where: { membershipId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return updated;
  });
  return memberNow(storeId, membership);
}

export async function setMembershipOverrides(
  storeId: string,
  membershipId: string,
  input: { overrides: unknown }
) {
  await requireMembershipInStore(storeId, membershipId);
  if (!Array.isArray(input.overrides) || input.overrides.length > PERMISSION_CODES.length) {
    throw new HttpError(
      400,
      "INVALID_OVERRIDES",
      "قائمة التجاوزات غير صالحة: كل صلاحية مرة واحدة."
    );
  }
  const seen = new Set<string>();
  const entries = input.overrides.map((entry: any) => {
    const permissionCode = assertPermissionCode(entry?.permissionCode);
    if (entry?.effect !== "allow" && entry?.effect !== "deny") {
      throw new HttpError(422, "INVALID_OVERRIDE_EFFECT", "أثر التجاوز: سماح أو منع.");
    }
    if (seen.has(permissionCode))
      throw new HttpError(422, "DUPLICATE_OVERRIDE", "كل صلاحية تُذكر مرة واحدة فقط.");
    seen.add(permissionCode);
    return { permissionCode, effect: entry.effect as "allow" | "deny" };
  });

  const membership = await prisma.$transaction(async (tx) => {
    await tx.staffMembershipPermissionOverride.deleteMany({ where: { membershipId } });
    if (entries.length) {
      await tx.staffMembershipPermissionOverride.createMany({
        data: entries.map((entry) => ({ membershipId, ...entry })),
      });
    }
    return tx.storeStaffMembership.update({
      where: { id: membershipId },
      data: { permissionVersion: { increment: 1 } },
      select: membershipSelect,
    });
  });
  return memberNow(storeId, membership);
}
