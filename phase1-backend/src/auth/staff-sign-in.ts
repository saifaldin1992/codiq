import { createTypedSession } from "./identity.js";
import { staffStoreDashboardPath } from "./redirects.js";

/**
 * The staff sign-in answer, for a store seat or a merchant seat (phase 32). Audit 14-ب: like
 * ق-218 for merchants — the session is real, but the only door open while the password is the
 * merchant's choice is «change my password».
 */
export async function staffSignIn(
  staff: { id: string; passwordSetByProvisionerAt: Date | null },
  store: { id: string; slug: string },
  binding: { membershipId: string } | { merchantMembershipId: string; landing?: string }
) {
  const mustChangePassword = Boolean(staff.passwordSetByProvisionerAt);
  const home = staffStoreDashboardPath(store.slug);
  const landing = "landing" in binding && binding.landing ? binding.landing : home;
  const accessToken =
    "membershipId" in binding
      ? await createTypedSession("staff", staff.id, store.id, binding.membershipId)
      : await createTypedSession(
          "staff",
          staff.id,
          store.id,
          undefined,
          binding.merchantMembershipId
        );
  return {
    accessToken,
    redirectTo: mustChangePassword ? `${home}/security` : landing,
    ...(mustChangePassword ? { mustChangePassword: true } : {}),
  };
}
