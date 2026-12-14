/**
 * Ideas study ع-3 — the store's own roles: read and changed with team.manage, the team screen's
 * own door. A staff member running the team (a store manager) is held to the delegation rule:
 * he cannot write into a role, nor hand out through one, a code he does not hold himself; and
 * he cannot rewrite or delete a role holding such a code.
 */
import type { Express } from "express";
import { requireStoreActor, type StoreActorContext } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  assignStoreRoleSchema,
  createStoreRoleSchema,
  storeRoleParamsSchema,
  updateStoreRoleSchema,
} from "../../http/schemas/store-roles.schema.js";
import { assertCapabilityAvailable } from "../../services/availability.service.js";
import { assertCanDelegate, assertMayActOn } from "../../services/staff-delegation.js";
import { storeMembership } from "../../services/staff.service.js";
import {
  assignStoreRole,
  createStoreRole,
  deleteStoreRole,
  listStoreRoles,
  storeRoleCodes,
  updateStoreRole,
} from "./service.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";

/** Rewriting or deleting a role is handing out (or taking back) every code it holds. */
async function assertMayTouchRole(context: StoreActorContext, roleId: string) {
  assertCanDelegate(context, { rolePermissions: await storeRoleCodes(context.store.id, roleId) });
}

export function registerStoreRoleRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/staff-roles",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "team.manage");
      response.status(200).json({ storeSlug: store.slug, roles: await listStoreRoles(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/staff-roles",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const context = await requireStoreActor(request, "team.manage");
      await assertCapabilityAvailable("team.staff", context.store);
      await assertPlanSwitch(context.store.merchantId, "custom_roles");
      const input = parseOrThrow(createStoreRoleSchema, request.body ?? {});
      assertCanDelegate(context, { rolePermissions: input.permissions });
      response.status(201).json({ role: await createStoreRole(context.store.id, input) });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/staff-roles/:roleId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const context = await requireStoreActor(request, "team.manage");
      await assertPlanSwitch(context.store.merchantId, "custom_roles");
      const { roleId } = parseOrThrow(storeRoleParamsSchema, request.params);
      const change = parseOrThrow(updateStoreRoleSchema, request.body ?? {});
      await assertMayTouchRole(context, roleId);
      assertCanDelegate(context, { rolePermissions: change.permissions });
      response.status(200).json({ role: await updateStoreRole(context.store.id, roleId, change) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/staff-roles/:roleId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const context = await requireStoreActor(request, "team.manage");
      const { roleId } = parseOrThrow(storeRoleParamsSchema, request.params);
      await assertMayTouchRole(context, roleId);
      await deleteStoreRole(context.store.id, roleId);
      response.status(204).end();
    })
  );
  registerRoleAssignment(app);
}

/** Handing a store role to a member, or taking it back (null). */
function registerRoleAssignment(app: Express) {
  app.put(
    "/merchant/stores/:storeSlug/team/:membershipId/custom-role",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const context = await requireStoreActor(request, "team.manage");
      const { store } = context;
      await assertCapabilityAvailable("team.staff", store);
      const { membershipId } = request.params;
      const { roleId } = parseOrThrow(assignStoreRoleSchema, request.body ?? {});
      // taking a member OUT of a custom role stays open on any plan
      if (roleId) await assertPlanSwitch(store.merchantId, "custom_roles");
      // Taking a role back leaves store_staff's own codes: those are handed out too.
      assertCanDelegate(context, {
        membershipId,
        ...(roleId
          ? { rolePermissions: await storeRoleCodes(store.id, roleId) }
          : { roleCode: "store_staff" }),
      });
      await assertMayActOn(context, membershipId);
      await assignStoreRole(store.id, membershipId, roleId);
      response.status(200).json({ membership: await storeMembership(store.id, membershipId) });
    })
  );
}
