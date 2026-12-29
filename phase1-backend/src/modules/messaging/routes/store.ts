/**
 * Messaging — the store's routes: its inbox, answers, closing, and saved replies. Each goes through
 * `requireStoreActor(…, "messages.reply")`: the store comes from the path and the session together.
 */
import type { Express, Request } from "express";
import { asyncRoute, requireTrustedWriteOrigin } from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { requireStoreActor } from "../../../auth/staff-permissions.js";
import type { Author, Party } from "../access.js";
import { closeConversation, setMuted } from "../desk.js";
import { inbox, thread } from "../inbox.js";
import { escalate, reportMessage } from "../moderation.js";
import { storeStart } from "../open.js";
import {
  createSavedReply,
  deleteSavedReply,
  listSavedReplies,
  updateSavedReply,
} from "../saved-replies.js";
import { deleteMessage, setBlock, storeSend } from "../thread.js";
import {
  inboxQuerySchema,
  muteSchema,
  savedRepliesQuerySchema,
  savedReplyPatchSchema,
  savedReplySchema,
  storeSendSchema,
  storeStartSchema,
  threadQuerySchema,
  escalateSchema,
  reportSchema,
} from "../schema.js";

async function storeParty(request: Request): Promise<{
  party: Party;
  storeId: string;
  storeSlug: string;
  author: Author;
  seesOrders: boolean;
}> {
  const { store, actor, permissions } = await requireStoreActor(request, "messages.reply");
  return {
    // ق-553: whether a customer's number may be put in his hands.
    seesOrders: permissions.has("orders.view"),
    party: { side: "store", storeId: store.id },
    storeId: store.id,
    storeSlug: store.slug,
    author: { kind: actor.kind === "staff" ? "staff" : "merchant", id: actor.id },
  };
}

function registerReading(app: Express) {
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
      const { storeId, author, seesOrders } = await storeParty(request);
      const input = { ...parseOrThrow(storeStartSchema, request.body ?? {}), seesOrders };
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
}

function registerWriting(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { storeId, author, seesOrders } = await storeParty(request);
      const input = { ...parseOrThrow(storeSendSchema, request.body ?? {}), seesOrders };
      response
        .status(201)
        .json(await storeSend(storeId, author, request.params.conversationId, input));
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
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      response.status(200).json(await setBlock(party, request.params.conversationId, true));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/messages/:conversationId/block",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      response.status(200).json(await setBlock(party, request.params.conversationId, false));
    })
  );
}

function registerDesk(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId/close",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      response.status(200).json(await closeConversation(party, request.params.conversationId));
    })
  );
  app.put(
    "/merchant/stores/:storeSlug/messages/:conversationId/mute",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      const { muted } = parseOrThrow(muteSchema, request.body ?? {});
      response.status(200).json(await setMuted(party, request.params.conversationId, muted));
    })
  );
}

function registerSavedReplies(app: Express) {
  app.get(
    "/merchant/stores/:storeSlug/saved-replies",
    asyncRoute(async (request, response) => {
      const { storeId, storeSlug } = await storeParty(request);
      const query = parseOrThrow(savedRepliesQuerySchema, request.query);
      response.status(200).json({ storeSlug, ...(await listSavedReplies(storeId, query)) });
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/saved-replies",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { storeId } = await storeParty(request);
      const input = parseOrThrow(savedReplySchema, request.body ?? {});
      response.status(201).json(await createSavedReply(storeId, input));
    })
  );
  app.patch(
    "/merchant/stores/:storeSlug/saved-replies/:replyId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { storeId } = await storeParty(request);
      const input = parseOrThrow(savedReplyPatchSchema, request.body ?? {});
      response.status(200).json(await updateSavedReply(storeId, request.params.replyId, input));
    })
  );
  app.delete(
    "/merchant/stores/:storeSlug/saved-replies/:replyId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { storeId } = await storeParty(request);
      response.status(200).json(await deleteSavedReply(storeId, request.params.replyId));
    })
  );
}

/** ر-ب: report the other side's message, or hand the conversation to Codiq support. */
function registerSafety(app: Express) {
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId/messages/:messageId/report",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      const { conversationId, messageId } = request.params;
      const input = parseOrThrow(reportSchema, request.body ?? {});
      response.status(201).json(await reportMessage(party, conversationId, messageId, input));
    })
  );
  app.post(
    "/merchant/stores/:storeSlug/messages/:conversationId/escalate",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { party } = await storeParty(request);
      const { reason } = parseOrThrow(escalateSchema, request.body ?? {});
      response.status(200).json(await escalate(party, request.params.conversationId, reason));
    })
  );
}

export function registerStoreMessageRoutes(app: Express) {
  registerReading(app);
  registerWriting(app);
  registerDesk(app);
  registerSavedReplies(app);
  registerSafety(app);
}
