/**
 * Phase 32 (ق-270, ق-276) — the merchant's own team (managers, accountants) and the manager's
 * way between the stores he runs.
 */
import type { Express } from "express";
import { requireMerchantContext } from "../../auth/merchant-context.js";
import { createTypedSession } from "../../auth/identity.js";
import { staffStoreDashboardPath } from "../../auth/redirects.js";
import {
  addMerchantMember,
  listMerchantTeam,
  updateMerchantMember,
} from "../../services/merchant-team.service.js";
import { removeMerchantMember } from "../../services/soft-delete/merchant-member.js";
import {
  listMerchantStores,
  merchantStoreForSwitch,
} from "../../services/merchant-store.service.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  createMerchantMemberSchema,
  updateMerchantMemberSchema,
} from "../../http/schemas/team.schema.js";
import { switchMerchantStoreSchema } from "../../http/schemas/merchant.schema.js";
import { asyncRoute, requireTrustedWriteOrigin, setWebSession } from "../../http/shared.js";

export function registerMerchantTeamRoutes(app: Express) {
  registerTeamMembers(app);
  registerTeamStores(app);
}

function registerTeamMembers(app: Express) {
  app.get(
    "/merchant/team",
    asyncRoute(async (request, response) => {
      const { merchantId } = await requireMerchantContext(request, "merchant.team.manage");
      response.status(200).json(await listMerchantTeam(merchantId));
    })
  );
  app.post(
    "/merchant/team",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { merchantId } = await requireMerchantContext(request, "merchant.team.manage");
      const body = parseOrThrow(createMerchantMemberSchema, request.body ?? {});
      response.status(201).json(await addMerchantMember(merchantId, body));
    })
  );
  app.patch(
    "/merchant/team/:memberId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { merchantId } = await requireMerchantContext(request, "merchant.team.manage");
      const body = parseOrThrow(updateMerchantMemberSchema, request.body ?? {});
      response
        .status(200)
        .json(await updateMerchantMember(merchantId, request.params.memberId, body));
    })
  );
  app.delete(
    "/merchant/team/:memberId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { merchantId } = await requireMerchantContext(request, "merchant.team.manage");
      response.status(200).json(await removeMerchantMember(merchantId, request.params.memberId));
    })
  );
}

function registerTeamStores(app: Express) {
  // The manager's stores, and the move between them. The owner has his own pair
  // (`/merchant/stores`, `/merchant/stores/switch`); these are for the team.
  app.get(
    "/merchant/team/stores",
    asyncRoute(async (request, response) => {
      const { merchantId } = await requireMerchantContext(request, "merchant.stores.manage");
      response.status(200).json({ stores: await listMerchantStores(merchantId) });
    })
  );
  app.post(
    "/merchant/team/stores/switch",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { merchantId, actor } = await requireMerchantContext(request, "merchant.stores.manage");
      const { storeSlug } = parseOrThrow(switchMerchantStoreSchema, request.body ?? {});
      const store = await merchantStoreForSwitch(merchantId, storeSlug);
      const accessToken =
        actor.kind === "staff"
          ? await createTypedSession(
              "staff",
              actor.id,
              store.id,
              undefined,
              actor.merchantMembershipId
            )
          : await createTypedSession("merchant", actor.id, store.id);
      setWebSession(response, accessToken);
      response.status(200).json({
        store,
        accessToken,
        redirectTo:
          actor.kind === "staff"
            ? staffStoreDashboardPath(store.slug)
            : `/merchant/stores/${encodeURIComponent(store.slug)}/dashboard`,
      });
    })
  );
}
