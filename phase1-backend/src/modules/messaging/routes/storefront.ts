/**
 * Messaging — the storefront customer's routes: his conversation with the store he is signed in to.
 * `requireStorefrontCustomer` takes the store from the path and refuses a session of another store.
 */
import type { Express, Request } from "express";
import {
  asyncRoute,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
} from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import type { BuyerParty } from "../access.js";
import { closeConversation, rateConversation, setMuted } from "../desk.js";
import { inbox, thread } from "../inbox.js";
import { escalate, reportMessage } from "../moderation.js";
import { customerOpen } from "../open.js";
import { buyerSend, deleteMessage, setBlock } from "../thread.js";
import {
  customerOpenSchema,
  inboxQuerySchema,
  muteSchema,
  ratingSchema,
  shopperSendSchema,
  threadQuerySchema,
  escalateSchema,
  reportSchema,
} from "../schema.js";

async function customerParty(request: Request): Promise<BuyerParty> {
  const { customer } = await requireStorefrontCustomer(request);
  return { side: "customer", customerId: customer.id, storeId: customer.storeId };
}

function registerReading(app: Express) {
  app.get(
    "/store/:storeSlug/account/messages",
    asyncRoute(async (request, response) => {
      const party = await customerParty(request);
      const query = parseOrThrow(inboxQuerySchema, request.query);
      response
        .status(200)
        .json({ storeSlug: request.params.storeSlug, ...(await inbox(party, query)) });
    })
  );
  app.post(
    "/store/:storeSlug/account/messages",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { customer } = await requireStorefrontCustomer(request);
      const { orderId } = parseOrThrow(customerOpenSchema, request.body ?? {});
      const { status, ...result } = await customerOpen(customer.id, customer.storeId, orderId);
      response.status(status).json(result);
    })
  );
  app.get(
    "/store/:storeSlug/account/messages/:conversationId",
    asyncRoute(async (request, response) => {
      const party = await customerParty(request);
      const query = parseOrThrow(threadQuerySchema, request.query);
      response.status(200).json(await thread(party, request.params.conversationId, query));
    })
  );
}

function registerWriting(app: Express) {
  app.post(
    "/store/:storeSlug/account/messages/:conversationId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      const input = parseOrThrow(shopperSendSchema, request.body ?? {});
      response.status(201).json(await buyerSend(party, request.params.conversationId, input));
    })
  );
  app.delete(
    "/store/:storeSlug/account/messages/:conversationId/messages/:messageId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      const { conversationId, messageId } = request.params;
      response.status(200).json(await deleteMessage(party, conversationId, messageId));
    })
  );
  app.post(
    "/store/:storeSlug/account/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      response.status(200).json(await setBlock(party, request.params.conversationId, true));
    })
  );
  app.delete(
    "/store/:storeSlug/account/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      response.status(200).json(await setBlock(party, request.params.conversationId, false));
    })
  );
}

/** Closing, the rating that follows it, and the unread-mail switch. */
function registerDesk(app: Express) {
  app.post(
    "/store/:storeSlug/account/messages/:conversationId/close",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      response.status(200).json(await closeConversation(party, request.params.conversationId));
    })
  );
  app.post(
    "/store/:storeSlug/account/messages/:conversationId/rating",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      const input = parseOrThrow(ratingSchema, request.body ?? {});
      response
        .status(201)
        .json(await rateConversation(party, request.params.conversationId, input));
    })
  );
  app.put(
    "/store/:storeSlug/account/messages/:conversationId/mute",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      const { muted } = parseOrThrow(muteSchema, request.body ?? {});
      response.status(200).json(await setMuted(party, request.params.conversationId, muted));
    })
  );
}

/** ر-ب: report the other side's message, or hand the conversation to Codiq support. */
function registerSafety(app: Express) {
  app.post(
    "/store/:storeSlug/account/messages/:conversationId/messages/:messageId/report",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      const { conversationId, messageId } = request.params;
      const input = parseOrThrow(reportSchema, request.body ?? {});
      response.status(201).json(await reportMessage(party, conversationId, messageId, input));
    })
  );
  app.post(
    "/store/:storeSlug/account/messages/:conversationId/escalate",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await customerParty(request);
      const { reason } = parseOrThrow(escalateSchema, request.body ?? {});
      response.status(200).json(await escalate(party, request.params.conversationId, reason));
    })
  );
}

export function registerStorefrontMessageRoutes(app: Express) {
  registerReading(app);
  registerWriting(app);
  registerDesk(app);
  registerSafety(app);
}
