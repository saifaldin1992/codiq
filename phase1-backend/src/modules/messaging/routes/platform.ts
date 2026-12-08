/**
 * Messaging ر-ب — the platform's routes. Two permissions, two desks:
 *   merchants.message   the conversations with stores, and announcements
 *   messages.moderate   reports on messages, and conversations escalated to support (audited);
 *                       and the model assistant's trial — its cost and its ratings (ر-د)
 * The owner holds both; a staff member holds what his role and overrides give him.
 */
import type { Express } from "express";
import { asyncRoute, requireTrustedWriteOrigin } from "../../../http/shared.js";
import { parseOrThrow } from "../../../http/validate.js";
import { requirePlatformActor } from "../../../auth/platform-permissions.js";
import { sendBroadcast, sentBroadcasts } from "../broadcasts.js";
import { assistantUsage } from "../assistant-usage.js";
import {
  decideReport,
  escalationQueue,
  openEscalated,
  reportQueue,
  resolveEscalation,
  supportReply,
} from "../moderation.js";
import { closeThread, platformDesk, platformThread, platformWrite } from "../platform-desk.js";
import {
  assistantUsageSchema,
  broadcastSchema,
  deskQuerySchema,
  escalationQueueSchema,
  pageQuerySchema,
  platformOpenSchema,
  platformSendSchema,
  reportDecisionSchema,
  reportQueueSchema,
  threadQuerySchema,
} from "../schema.js";

function registerDesk(app: Express) {
  app.get(
    "/platform/messages/threads",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "merchants.message");
      response.status(200).json(await platformDesk(parseOrThrow(deskQuerySchema, request.query)));
    })
  );
  app.post(
    "/platform/messages/threads",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "merchants.message");
      const { storeSlug, body } = parseOrThrow(platformOpenSchema, request.body ?? {});
      response.status(201).json(await platformWrite(actor, { storeSlug }, body));
    })
  );
  app.get(
    "/platform/messages/threads/:threadId",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "merchants.message");
      const query = parseOrThrow(threadQuerySchema, request.query);
      response.status(200).json(await platformThread(request.params.threadId, query));
    })
  );
  app.post(
    "/platform/messages/threads/:threadId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "merchants.message");
      const { body } = parseOrThrow(platformSendSchema, request.body ?? {});
      const { threadId } = request.params;
      response.status(201).json(await platformWrite(actor, { threadId }, body));
    })
  );
  app.post(
    "/platform/messages/threads/:threadId/close",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await requirePlatformActor(request, "merchants.message");
      response.status(200).json(await closeThread(request.params.threadId));
    })
  );
}

function registerBroadcasts(app: Express) {
  app.get(
    "/platform/messages/broadcasts",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "merchants.message");
      response.status(200).json(await sentBroadcasts(parseOrThrow(pageQuerySchema, request.query)));
    })
  );
  app.post(
    "/platform/messages/broadcasts",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "merchants.message");
      const input = parseOrThrow(broadcastSchema, request.body ?? {});
      response.status(201).json(await sendBroadcast(actor, input));
    })
  );
}

function registerReports(app: Express) {
  app.get(
    "/platform/messages/assistant-usage",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "messages.moderate");
      const { days } = parseOrThrow(assistantUsageSchema, request.query);
      response.status(200).json(await assistantUsage(days));
    })
  );
  app.get(
    "/platform/messages/reports",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "messages.moderate");
      response.status(200).json(await reportQueue(parseOrThrow(reportQueueSchema, request.query)));
    })
  );
  app.post(
    "/platform/messages/reports/:reportId/decision",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "messages.moderate");
      const { decision } = parseOrThrow(reportDecisionSchema, request.body ?? {});
      response.status(200).json(await decideReport(actor, request.params.reportId, decision));
    })
  );
}

function registerEscalations(app: Express) {
  app.get(
    "/platform/messages/escalations",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "messages.moderate");
      const query = parseOrThrow(escalationQueueSchema, request.query);
      response.status(200).json(await escalationQueue(query));
    })
  );
  app.get(
    "/platform/messages/escalations/:conversationId",
    asyncRoute(async (request, response) => {
      const { actor } = await requirePlatformActor(request, "messages.moderate");
      const { cursor } = parseOrThrow(pageQuerySchema, request.query);
      const { conversationId } = request.params;
      response.status(200).json(await openEscalated(actor, conversationId, cursor));
    })
  );
  app.post(
    "/platform/messages/escalations/:conversationId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "messages.moderate");
      const { body } = parseOrThrow(platformSendSchema, request.body ?? {});
      response.status(201).json(await supportReply(actor, request.params.conversationId, body));
    })
  );
  app.post(
    "/platform/messages/escalations/:conversationId/resolve",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "messages.moderate");
      response.status(200).json(await resolveEscalation(actor, request.params.conversationId));
    })
  );
}

export function registerPlatformMessageRoutes(app: Express) {
  registerDesk(app);
  registerBroadcasts(app);
  registerReports(app);
  registerEscalations(app);
}
