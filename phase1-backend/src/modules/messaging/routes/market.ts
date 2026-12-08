/** Messaging — the market shopper's routes. Every one is his own: `requireShopper` first. */
import type { Express, Request } from "express";
import { asyncRoute, requireTrustedWriteOrigin } from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { requireShopper } from "../../market-account/shopper-auth.js";
import type { BuyerParty } from "../access.js";
import { closeConversation, rateConversation, setMuted } from "../desk.js";
import { inbox, thread } from "../inbox.js";
import { escalate, reportMessage } from "../moderation.js";
import { shopperOpen } from "../open.js";
import { buyerSend, deleteMessage, setBlock } from "../thread.js";
import {
  inboxQuerySchema,
  muteSchema,
  openConversationSchema,
  ratingSchema,
  shopperSendSchema,
  threadQuerySchema,
  escalateSchema,
  reportSchema,
} from "../schema.js";

async function shopperParty(request: Request): Promise<BuyerParty> {
  const { shopper } = await requireShopper(request);
  return { side: "shopper", shopperId: shopper.id };
}

function registerReading(app: Express) {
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
}

function registerWriting(app: Express) {
  app.post(
    "/market/messages/:conversationId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      const input = parseOrThrow(shopperSendSchema, request.body ?? {});
      response.status(201).json(await buyerSend(party, request.params.conversationId, input));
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
}

/** Closing, the rating that follows it, and the unread-mail switch. */
function registerDesk(app: Express) {
  app.post(
    "/market/messages/:conversationId/close",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      response.status(200).json(await closeConversation(party, request.params.conversationId));
    })
  );
  app.post(
    "/market/messages/:conversationId/rating",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      const input = parseOrThrow(ratingSchema, request.body ?? {});
      response
        .status(201)
        .json(await rateConversation(party, request.params.conversationId, input));
    })
  );
  app.put(
    "/market/messages/:conversationId/mute",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      const { muted } = parseOrThrow(muteSchema, request.body ?? {});
      response.status(200).json(await setMuted(party, request.params.conversationId, muted));
    })
  );
}

/** ر-ب: report the other side's message, or hand the conversation to Codiq support. */
function registerSafety(app: Express) {
  app.post(
    "/market/messages/:conversationId/messages/:messageId/report",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      const { conversationId, messageId } = request.params;
      const input = parseOrThrow(reportSchema, request.body ?? {});
      response.status(201).json(await reportMessage(party, conversationId, messageId, input));
    })
  );
  app.post(
    "/market/messages/:conversationId/escalate",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const party = await shopperParty(request);
      const { reason } = parseOrThrow(escalateSchema, request.body ?? {});
      response.status(200).json(await escalate(party, request.params.conversationId, reason));
    })
  );
}

export function registerMarketMessageRoutes(app: Express) {
  registerReading(app);
  registerWriting(app);
  registerDesk(app);
  registerSafety(app);
}
