/**
 * Messaging slice ر-أ — the store and its customer.
 *
 *   shopper  /market/messages(/:conversationId(/block|/messages/:messageId))
 *   store    /merchant/stores/:storeSlug/messages(...)   (messages.reply, to read and to answer)
 *
 * The store side always goes through `requireStoreActor`: the store comes from the path and the
 * session together, so each store's inbox is its own (ق-262, spec §٢-١).
 */
import type { Express, Request } from "express";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { requireStoreActor } from "../../auth/staff-permissions.js";
import { requireShopper } from "../market-account/shopper-auth.js";
import type { Author, Party } from "./access.js";
import { inbox, shopperOpen, storeStart, thread } from "./inbox.js";
import { deleteMessage, setBlock, shopperSend, storeSend } from "./thread.js";
import {
  inboxQuerySchema,
  openConversationSchema,
  shopperSendSchema,
  storeSendSchema,
  storeStartSchema,
  threadQuerySchema,
} from "./schema.js";

async function shopperParty(request: Request): Promise<Party> {
  const { shopper } = await requireShopper(request);
  return { side: "shopper", shopperId: shopper.id };
}

async function storeParty(
  request: Request
): Promise<{ party: Party; storeId: string; storeSlug: string; author: Author }> {
  const { store, actor } = await requireStoreActor(request, "messages.reply");
  return {
    party: { side: "store", storeId: store.id },
    storeId: store.id,
    storeSlug: store.slug,
    author: { kind: actor.kind === "staff" ? "staff" : "merchant", id: actor.id },
  };
}

function registerShopperRoutes(app: Express) {
  app.get(
    "/market/messages",
    asyncRoute(async (request, response) => {
      const party = await shopperParty(request);
      response.status(200).json(await inbox(party, parseOrThrow(inboxQuerySchema, request.query)));
    })
  );
  app.post(
    "/market/messages",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      const input = parseOrThrow(openConversationSchema, request.body ?? {});
      const { status, ...result } = await shopperOpen(shopper.id, input);
      response.status(status).json(result);
    })
  );
  app.get(
    "/market/messages/:conversationId",
    asyncRoute(async (request, response) => {
      const party = await shopperParty(request);
      const query = parseOrThrow(threadQuerySchema, request.query);
      response.status(200).json(await thread(party, request.params.conversationId, query));
    })
  );
  app.post(
    "/market/messages/:conversationId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      const input = parseOrThrow(shopperSendSchema, request.body ?? {});
      response
        .status(201)
        .json(await shopperSend(shopper.id, request.params.conversationId, input));
    })
  );
  app.delete(
    "/market/messages/:conversationId/messages/:messageId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      const { conversationId, messageId } = request.params;
      response.status(200).json(await deleteMessage(party, conversationId, messageId));
    })
  );
}

function registerStoreRoutes(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/messages",
    asyncRoute(async (request, response) => {
      const { party, storeSlug } = await storeParty(request);
      const query = parseOrThrow(inboxQuerySchema, request.query);
      response.status(200).json({ storeSlug, ...(await inbox(party, query)) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/messages",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { storeId, author } = await storeParty(request);
      const input = parseOrThrow(storeStartSchema, request.body ?? {});
      const { status, ...result } = await storeStart(storeId, author, input);
      response.status(status).json(result);
    })
  );
  app.get(
    "/merchant/stores/:storeSlug/messages/:conversationId",
    asyncRoute(async (request, response) => {
      const { party, storeSlug } = await storeParty(request);
      const query = parseOrThrow(threadQuerySchema, request.query);
      const result = await thread(party, request.params.conversationId, query);
      response.status(200).json({ storeSlug, ...result });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { storeId, author } = await storeParty(request);
      const { body } = parseOrThrow(storeSendSchema, request.body ?? {});
      response
        .status(201)
        .json(await storeSend(storeId, author, request.params.conversationId, body));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/messages/:conversationId/messages/:messageId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      const { conversationId, messageId } = request.params;
      response.status(200).json(await deleteMessage(party, conversationId, messageId));
    })
  );
}

/** Blocking, from either side: it stops both directions; only the side that blocked lifts it. */
function registerBlockRoutes(app: Express) {
  app.post(
    "/market/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      response.status(200).json(await setBlock(party, request.params.conversationId, true));
    })
  );
  app.delete(
    "/market/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      response.status(200).json(await setBlock(party, request.params.conversationId, false));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = (await storeParty(request)).party;
      response.status(200).json(await setBlock(party, request.params.conversationId, true));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = (await storeParty(request)).party;
      response.status(200).json(await setBlock(party, request.params.conversationId, false));
    })
  );
}

export function registerMessagingRoutes(app: Express) {
  registerShopperRoutes(app);
  registerStoreRoutes(app);
  registerBlockRoutes(app);
}
