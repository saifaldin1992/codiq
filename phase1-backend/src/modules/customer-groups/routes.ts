/**
 * Ideas study ت-2 — customer groups. Reading rides `customers.view` (the directory's own door);
 * every change is `customers.manage`, the code a manual customer needs.
 */
import type { Express } from "express";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  customerGroupNameSchema,
  groupMembersSchema,
  groupParamsSchema,
} from "../../http/schemas/customer-groups.schema.js";
import {
  createCustomerGroup,
  deleteCustomerGroup,
  listCustomerGroups,
  renameCustomerGroup,
  setGroupMembers,
} from "./service.js";

export function registerCustomerGroupRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/customer-groups",
    asyncRoute(async (request, response) => {
      const { store } = await requireStoreActor(request, "customers.view");
      response
        .status(200)
        .json({ storeSlug: store.slug, groups: await listCustomerGroups(store.id) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/customer-groups",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "customers.manage");
      const { name } = parseOrThrow(customerGroupNameSchema, request.body ?? {});
      response.status(201).json({ group: await createCustomerGroup(store.id, name) });
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/customer-groups/:groupId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "customers.manage");
      const { groupId } = parseOrThrow(groupParamsSchema, request.params);
      const { name } = parseOrThrow(customerGroupNameSchema, request.body ?? {});
      response.status(200).json({ group: await renameCustomerGroup(store.id, groupId, name) });
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/customer-groups/:groupId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "customers.manage");
      const { groupId } = parseOrThrow(groupParamsSchema, request.params);
      await deleteCustomerGroup(store.id, groupId);
      response.status(204).end();
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/customer-groups/:groupId/members",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store } = await requireStoreActor(request, "customers.manage");
      const { groupId } = parseOrThrow(groupParamsSchema, request.params);
      const change = parseOrThrow(groupMembersSchema, request.body ?? {});
      response.status(200).json({ group: await setGroupMembers(store.id, groupId, change) });
    })
  );
}
