/**
 * Phase 32 (ق-276) — `requireMerchantContext`: the guard for `/merchant/*` routes that belong to
 * the merchant rather than to one of his stores (finance, subscription, team).
 *
 * The owner passes with every code. A merchant-level member passes with his role's codes. A
 * store employee — whose session names a store membership — never passes: the merchant's money
 * and team are not a store's to show.
 */
import type { Request } from "express";
import { HttpError } from "./auth.errors.js";
import { readSessionClaims, verifyTypedSession } from "./identity.js";
import {
  liveMerchantMember,
  MERCHANT_PERMISSION_CODES,
  merchantPermissionsFor,
  type MerchantPermissionCode,
} from "./merchant-membership.js";
import { assertMerchantOwnsHisPassword } from "./merchant-password.js";
import { bearerTokenFromRequest } from "./staff-permissions.js";
import { identityBoundaryMessage } from "./redirects.js";
import { touchSession } from "../services/session.service.js";

type MerchantActor =
  | { kind: "merchant"; id: string }
  | { kind: "staff"; id: string; merchantMembershipId: string; roleCode: string };

interface MerchantContext {
  merchantId: string;
  actor: MerchantActor;
  permissions: Set<MerchantPermissionCode>;
}

export async function requireMerchantContext(
  request: Request,
  permission: MerchantPermissionCode
): Promise<MerchantContext> {
  const token = bearerTokenFromRequest(request);
  const kind = readSessionClaims(token).identityKind;
  if (kind === "merchant") {
    const claims = await verifyTypedSession(token, "merchant");
    await assertMerchantOwnsHisPassword(claims.subjectId);
    touchSession(claims, request);
    return {
      merchantId: claims.subjectId,
      actor: { kind: "merchant", id: claims.subjectId },
      permissions: new Set(MERCHANT_PERMISSION_CODES),
    };
  }
  if (kind === "staff") {
    const claims = await verifyTypedSession(token, "staff");
    if (!claims.merchantMembershipId)
      throw new HttpError(403, "MERCHANT_SCOPE_DENIED", "هذه الصفحة لصاحب المتجر وفريقه الإداري.");
    const member = await liveMerchantMember(claims.merchantMembershipId, claims.subjectId);
    if (member.staff.passwordSetByProvisionerAt)
      throw new HttpError(
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "كلمة المرور الحالية اختارها التاجر عند إضافتك. غيّرها من «الأمان» لتتابع — بعدها لا يعرفها غيرك."
      );
    const permissions = merchantPermissionsFor(member.roleCode);
    if (!permissions.has(permission))
      throw new HttpError(403, "MERCHANT_PERMISSION_DENIED", "دورك في فريق التاجر لا يشمل هذا.");
    touchSession(claims, request);
    return {
      merchantId: member.merchantId,
      actor: {
        kind: "staff",
        id: member.staff.id,
        merchantMembershipId: member.id,
        roleCode: member.roleCode,
      },
      permissions,
    };
  }
  throw new HttpError(
    403,
    "IDENTITY_BOUNDARY_DENIED",
    identityBoundaryMessage(kind, "تاجر أو عضو في فريقه")
  );
}
