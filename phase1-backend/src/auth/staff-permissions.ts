/**
 * codiq phase 14 — server-side staff permission contract (D14-01..D14-07).
 * The resolver reads role + overrides from the database on every sensitive request;
 * no role, storeId, or membershipId coming from a request body is ever trusted.
 */
import { touchSession } from "../services/session.service.js";
import type { Request } from "express";
import { prisma } from "../db/prisma.js";
import { featureStopped } from "../services/entitlement/switches.js";
import { HttpError } from "./auth.errors.js";
import { readSessionClaims, verifyTypedSession, type SessionClaims } from "./identity.js";
import { identityBoundaryMessage } from "./redirects.js";
import { readWebSessionCookie } from "../http/session-cookie.js";
import { liveMerchantMember, projectsStorePermissions } from "./merchant-membership.js";
import { assertMerchantOwnsHisPassword } from "./merchant-password.js";
import { resolveStoreBySlug } from "./store-by-slug.js";
import { isApiKeyToken, resolveApiKeyActor } from "./api-key-actor.js";
import { holdsPermissions } from "./permission-check.js";

export const PERMISSION_CODES = [
  "catalog.products.view",
  "catalog.products.create",
  "catalog.products.update",
  "catalog.products.delete",
  "catalog.categories.manage",
  "inventory.update",
  "orders.view",
  "orders.update",
  "customers.view",
  // D-64 (ق-244): creating a customer by hand was gated by `customers.view` — a
  // READ permission on a WRITE route, the one least-privilege hole in the
  // D14-04 matrix. Its own code now; store_manager holds it by role (every code),
  // store_staff does not.
  "customers.manage",
  "team.manage",
  "settings.manage",
  // PG-2: the trash bin and the activity log. All three are store_manager-only
  // (see ROLE_PERMISSION_MATRIX): a store_staff member must not be able to read
  // the log that names whoever disabled him, nor to undo a manager's removal.
  "catalog.trash.view",
  "catalog.trash.restore",
  "catalog.audit.view",
  // ق-132: operating a till. Deliberately SEPARATE from orders.update — a
  // cashier sells at the counter without being able to edit delivery orders,
  // read reports, or see anyone else's takings.
  "pos.sell",
  // ق-262 (messaging slice ر-أ): reading and answering the store's conversations
  // with its customers. Not in store_staff's role: the owner hands it out, because
  // whoever holds it speaks to customers in the store's name.
  "messages.reply",
  // ق-522: giving money back at the till. Not in store_staff's role: the merchant hands it out.
  "pos.return",
  // ق-532: what a product costs and what it earns. In NO role: the merchant turns it on, one
  // employee at a time.
  "catalog.costs.manage",
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

/** ق-323: what an API key may do — the codes before `customers.manage`. Read at call time. */
export const KEY_PERMISSIONS: readonly PermissionCode[] = PERMISSION_CODES.slice(
  0,
  PERMISSION_CODES.indexOf("customers.manage")
);

export const STAFF_ROLE_CODES = ["store_manager", "store_staff"] as const;
export type StaffRoleCode = (typeof STAFF_ROLE_CODES)[number];

/** ق-532: a manager holds every code but the costs, which only the merchant hands out. */
const MANAGER_CODES = PERMISSION_CODES.filter((code) => code !== "catalog.costs.manage");

/** Owner-approved D14-04 matrix. store_staff holds the operational four. */
export const ROLE_PERMISSION_MATRIX: Record<StaffRoleCode, readonly PermissionCode[]> = {
  store_manager: MANAGER_CODES,
  store_staff: [
    "catalog.products.view",
    "inventory.update",
    "orders.view",
    "orders.update",
    "pos.sell",
  ],
};

export function assertPermissionCode(value: unknown): PermissionCode {
  if (typeof value !== "string" || !PERMISSION_CODES.includes(value as PermissionCode)) {
    throw new HttpError(422, "INVALID_PERMISSION_CODE", "صلاحية غير معروفة.");
  }
  return value as PermissionCode;
}

export function assertStaffRoleCode(value: unknown): StaffRoleCode {
  if (typeof value !== "string" || !STAFF_ROLE_CODES.includes(value as StaffRoleCode)) {
    throw new HttpError(422, "INVALID_STAFF_ROLE", "الأدوار المتاحة: مدير متجر أو موظف متجر.");
  }
  return value as StaffRoleCode;
}

/** Ideas study ع-3: what a store-named role may hold — every code but running the team. */
export const CUSTOM_ROLE_CODES = PERMISSION_CODES.filter((code) => code !== "team.manage");

/** What `resolvePermissionSet` reads; every membership query that resolves selects this. */
export const MEMBERSHIP_PERMISSION_SELECT = {
  roleCode: true,
  permissionOverrides: { select: { permissionCode: true, effect: true } },
  customRole: { select: { permissions: true } },
} as const;

/**
 * The role's codes — the store's own role when the member holds one (ع-3), else the D14-04
 * matrix — then the member's overrides. One override per code: allow grants, deny removes.
 * `customRole` is required, not optional, so no caller can forget to read it.
 *
 * ق-511: once the plan has stopped the store's own roles (`rolesStopped`), one still held gives
 * what an ordinary employee has too, and nothing it did not give: stopping never opens anything.
 */
export function resolvePermissionSet(
  membership: {
    roleCode: string;
    permissionOverrides: readonly { permissionCode: string; effect: string }[];
    customRole: { permissions: readonly string[] } | null;
  },
  rolesStopped = false
): Set<PermissionCode> {
  const custom = membership.customRole?.permissions;
  const ordinary: readonly PermissionCode[] = ROLE_PERMISSION_MATRIX.store_staff;
  const mayHold = rolesStopped ? ordinary : CUSTOM_ROLE_CODES;
  const base = custom
    ? mayHold.filter((code) => custom.includes(code))
    : (ROLE_PERMISSION_MATRIX[membership.roleCode as StaffRoleCode] ?? []);
  const granted = new Set<PermissionCode>(base);
  for (const override of membership.permissionOverrides) {
    const code = override.permissionCode as PermissionCode;
    if (!PERMISSION_CODES.includes(code)) continue;
    if (override.effect === "allow") granted.add(code);
    else if (override.effect === "deny") granted.delete(code);
  }
  return granted;
}

interface StoreStaffContext {
  claims: SessionClaims;
  store: { id: string; slug: string; merchantId: string };
  staff: { id: string; email: string; displayName: string };
  /** Audit 14-ب: true only when the caller opted in with `allowPasswordChangePending`. */
  mustChangePassword: boolean;
  membership: { id: string; roleCode: string; permissionVersion: number };
  permissions: Set<PermissionCode>;
}

export type StoreActor =
  | { kind: "merchant"; id: string; apiKeyId?: string }
  | { kind: "staff"; id: string; membershipId: string; merchantLevel?: true };

export interface StoreActorContext {
  store: { id: string; slug: string; merchantId: string };
  actor: StoreActor;
  /**
   * The FULL resolved permission set of the actor (the owning merchant holds
   * every code by construction). Endpoints that serve more than one permission
   * domain — the MD-1 unified search is the first — read this instead of relying
   * on the single code the guard was called with, so each domain in the response
   * can be gated by its own permission rather than by one proxy guard.
   */
  permissions: Set<PermissionCode>;
}

export function bearerTokenFromRequest(request: Request): string {
  const header = request.header("authorization");
  if (header?.startsWith("Bearer ")) return header.slice("Bearer ".length);
  const sessionCookie = readWebSessionCookie(request);
  if (sessionCookie) return sessionCookie;
  throw new HttpError(401, "MISSING_SESSION", "سجّل الدخول لمتابعة هذه الخطوة.");
}

/**
 * D14-07 live gate: a valid staff session is not enough — the staff record and the exact
 * membership bound to the session must still be active on every request.
 */
/**
 * Audit 14-ب: `allowPasswordChangePending` is for the ONE caller that must still
 * answer while the employee holds a merchant-chosen password — the session probe,
 * so the dashboard can load and send him to «الأمان». Every other surface refuses.
 */
export async function requireStoreStaff(
  request: Request,
  options: { allowPasswordChangePending?: boolean } = {}
): Promise<StoreStaffContext> {
  const claims = await verifyTypedSession(bearerTokenFromRequest(request), "staff");
  const store = await resolveStoreBySlug(request.params.storeSlug);
  if (store.id !== claims.storeId) {
    throw new HttpError(403, "STORE_BOUNDARY_DENIED", "هذا المتجر ليس ضمن عضوياتك.");
  }
  // Phase 32 (ق-276): a merchant-level member — the store must be his merchant's, and his role
  // projects the store permissions (manager: as a store manager; accountant: none).
  if (claims.merchantMembershipId) {
    const member = await liveMerchantMember(
      claims.merchantMembershipId,
      claims.subjectId,
      store.merchantId
    );
    const codes = projectsStorePermissions(member.roleCode) ? MANAGER_CODES : [];
    return staffContext(request, options, claims, store, member.staff, {
      membership: { id: member.id, roleCode: `merchant_${member.roleCode}`, permissionVersion: 1 },
      permissions: new Set(codes),
    });
  }
  const membership = await prisma.storeStaffMembership.findFirst({
    // PG-2: a removed membership must not resolve permissions on ANY request.
    where: {
      id: claims.membershipId!,
      staffId: claims.subjectId,
      storeId: store.id,
      deletedAt: null,
    },
    select: {
      id: true,
      roleCode: true,
      isActive: true,
      permissionVersion: true,
      staff: {
        select: {
          id: true,
          email: true,
          displayName: true,
          isActive: true,
          passwordSetByProvisionerAt: true,
        },
      },
      permissionOverrides: { select: { permissionCode: true, effect: true } },
      customRole: { select: { permissions: true } },
    },
  });
  if (!membership || !membership.isActive || !membership.staff.isActive) {
    throw new HttpError(
      401,
      "STAFF_ACCESS_REVOKED",
      "عضويتك في هذا المتجر موقوفة — تواصل مع صاحب المتجر."
    );
  }
  return staffContext(request, options, claims, store, membership.staff, {
    membership: {
      id: membership.id,
      roleCode: membership.roleCode,
      permissionVersion: membership.permissionVersion,
    },
    permissions: resolvePermissionSet(
      membership,
      membership.customRole !== null &&
        (await featureStopped({ id: store.merchantId }, "custom_roles"))
    ),
  });
}

function staffContext(
  request: Request,
  options: { allowPasswordChangePending?: boolean },
  claims: SessionClaims,
  store: Awaited<ReturnType<typeof resolveStoreBySlug>>,
  staff: {
    id: string;
    email: string;
    displayName: string;
    passwordSetByProvisionerAt: Date | null;
  },
  grant: Pick<StoreStaffContext, "membership" | "permissions">
): StoreStaffContext {
  const mustChangePassword = Boolean(staff.passwordSetByProvisionerAt);
  if (mustChangePassword && !options.allowPasswordChangePending) {
    throw new HttpError(
      403,
      "PASSWORD_CHANGE_REQUIRED",
      "كلمة المرور الحالية اختارها التاجر عند إضافتك. غيّرها من «الأمان» لتتابع — بعدها لا يعرفها غيرك."
    );
  }
  // ق-192: a staff member works FOR a merchant, so a disabled merchant revokes
  // his people too. Without this, disabling a merchant left every one of his
  // staff writing to the store he was just stopped from touching — a wider hole
  // than the merchant's own, because a store may have many.
  //
  // `store.isActive` is deliberately NOT checked here. Deactivating a store is
  // how the platform hides a storefront, and the trial-expiry service argues at
  // length that locking the merchant out of the dashboard «where he would fix
  // it» is indefensible; whether that argument extends to his staff is a product
  // decision nobody has made. It is recorded as D-95 rather than decided here.
  if (!store.merchant.isActive) {
    throw new HttpError(403, "MERCHANT_DISABLED", "حساب التاجر موقوف — تواصل مع إدارة المنصة.");
  }
  // Phase 19: the employee's own «جلساتي» list shows each session's device and last use.
  touchSession(claims, request);
  return {
    claims,
    store,
    staff: { id: staff.id, email: staff.email, displayName: staff.displayName },
    mustChangePassword,
    ...grant,
  };
}

/**
 * Store authorization for endpoints shared by the owning merchant and permitted staff.
 * The merchant owner authorizes through store ownership exactly as before phase 14;
 * staff authorize through the live membership + resolver, never through client input.
 */
export async function requireStoreActor(
  request: Request,
  permission: PermissionCode
): Promise<StoreActorContext> {
  return resolveStoreActor(request, [permission], "every");
}

/** ق-546: a number written into the stock is stock work, whichever door it comes through. */
export function assertMayStock(permissions: Set<PermissionCode>, quantity: number) {
  if (quantity <= 0 || permissions.has("inventory.update")) return;
  throw new HttpError(
    403,
    "STAFF_PERMISSION_DENIED",
    "كتابة الكمية تحتاج صلاحيّة «تحديث المخزون». اترك الكمية صفراً، أو اطلبها من صاحب المتجر.",
    { missing: ["inventory.update"] }
  );
}

/**
 * The store's owner or any live member of its staff, whatever his permissions — for what every
 * member of a team may do (ر-ج: the team room). Every check of `requireStoreActor` still runs:
 * a removed or deactivated membership is refused on its next request.
 */
export async function requireStoreMember(request: Request): Promise<StoreActorContext> {
  const context = await resolveStoreActor(request, [], "every");
  // Phase 32: the room is the store's own team; a merchant-level member is not on its roster.
  if (context.actor.kind === "staff" && context.actor.merchantLevel)
    throw new HttpError(403, "STAFF_PERMISSION_DENIED", "غرفة الفريق لفريق هذا المتجر نفسه.");
  return context;
}

/**
 * Same guard, but the actor only needs ONE of the listed permissions to pass.
 * The caller is then obliged to gate each part of its response on the matching
 * code through the returned `permissions` set — see the unified search route.
 */
export async function requireStoreActorAny(
  request: Request,
  permissions: readonly PermissionCode[]
): Promise<StoreActorContext> {
  return resolveStoreActor(request, permissions, "some");
}

async function resolveStoreActor(
  request: Request,
  permissions: readonly PermissionCode[],
  mode: "every" | "some"
): Promise<StoreActorContext> {
  const token = bearerTokenFromRequest(request);
  // ق-323: a store's API key acts as its owner, within the key's own permissions.
  if (isApiKeyToken(token)) return resolveApiKeyActor(request, token, permissions, mode);
  const kind = readSessionClaims(token).identityKind;
  if (kind === "merchant") {
    const claims = await verifyTypedSession(token, "merchant");
    // Phase 19: records that this session was used, and from what browser, so
    // its owner can recognise it in his own list. Fire-and-forget by design.
    touchSession(claims, request);
    const store = await resolveStoreBySlug(request.params.storeSlug);
    if (store.id !== claims.storeId || store.merchantId !== claims.subjectId) {
      throw new HttpError(403, "STORE_BOUNDARY_DENIED", "هذا المتجر ليس من متاجرك.");
    }
    // ق-192 — the platform disabled him and he kept working for up to eight hours.
    //
    // `decideMerchantApproval` sets `merchant.isActive = false` on a rejection or
    // a disable, and `requireMerchantStore` (http/shared.ts) has always refused a
    // disabled merchant with this exact error. THIS guard — the one almost every
    // store route actually uses — never asked. So the owner's decision to stop a
    // merchant took effect on his NEXT LOGIN rather than his next request, and a
    // merchant told he was rejected kept full write access to orders, catalogue,
    // customers and settings until his token expired.
    //
    // The two guards disagreeing was the defect. They agree now, in wording and
    // in status, because a route's choice of guard must never change who may act.
    if (!store.merchant.isActive) {
      throw new HttpError(403, "MERCHANT_DISABLED", "حساب التاجر موقوف — تواصل مع إدارة المنصة.");
    }
    // ق-218, and for the same reason ق-192 put `isActive` here: THIS is the guard
    // almost every store route actually uses, so a rule that lives only in
    // `requireMerchantStore` is a rule most of the platform never asks about.
    await assertMerchantOwnsHisPassword(
      claims.subjectId,
      store.merchant.passwordSetByProvisionerAt
    );
    return {
      store,
      actor: { kind: "merchant", id: claims.subjectId },
      permissions: new Set(PERMISSION_CODES),
    };
  }
  if (kind === "staff") {
    const context = await requireStoreStaff(request);
    if (!holdsPermissions(context.permissions, permissions, mode)) {
      const missing = permissions.filter((code) => !context.permissions.has(code));
      throw new HttpError(
        403,
        "STAFF_PERMISSION_DENIED",
        "هذا ليس ضمن صلاحيّات حسابك في المتجر. اطلبه من صاحب المتجر.",
        { missing }
      );
    }
    return {
      store: context.store,
      actor: {
        kind: "staff",
        id: context.staff.id,
        membershipId: context.membership.id,
        ...(context.claims.merchantMembershipId ? { merchantLevel: true as const } : {}),
      },
      permissions: context.permissions,
    };
  }
  // PS-3: a store surface takes the merchant himself or one of his staff.
  throw new HttpError(
    403,
    "IDENTITY_BOUNDARY_DENIED",
    identityBoundaryMessage(kind, "تاجر أو موظّف متجر")
  );
}
