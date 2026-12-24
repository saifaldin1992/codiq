/**
 * The owner's home in one reading, and (ق-496, ق-498) the two his screens need before an act: how
 * many merchants it reaches, and the store or the merchant it is for, found by name. These two are
 * open to whoever holds one of the jobs that act on them.
 */
import type { Express } from "express";
import {
  requirePlatformActor,
  requirePlatformActorOfAny,
} from "../../auth/platform-permissions.js";
import { messagesAwaitingPlatform } from "../../modules/messaging/awaiting.js";
import { merchantReach } from "../../services/merchant-audience.js";
import { awaitingDecisions } from "../../services/platform-awaiting.js";
import { platformOverview } from "../../services/platform-overview.service.js";
import { platformTargets } from "../../services/platform-search.js";
import {
  platformReachQuerySchema,
  platformTargetsQuerySchema,
} from "../schemas/platform.schema.js";
import { asyncRoute } from "../shared.js";
import { parseOrThrow } from "../validate.js";

const ACTING = [
  "merchants.manage",
  "merchants.message",
  "plans.manage",
  "services.manage",
  "availability.manage",
  "finance.settle",
] as const;

export function registerPlatformReachRoutes(app: Express) {
  // P27-13 (ق-101) — one aggregate call for the owner's home page. It replaces
  // three list-and-count-in-the-browser fetches, one of which («عدد التجار») was
  // silently wrong the moment the platform outgrew a single page of merchants.
  app.get(
    "/platform/overview",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "overview.view");
      const [awaiting, figures] = await Promise.all([
        messagesAwaitingPlatform().then(awaitingDecisions),
        platformOverview(request.query.days),
      ]);
      response.status(200).json({ overview: { awaiting, ...figures } });
    })
  );
  app.get(
    "/platform/reach",
    asyncRoute(async (request, response) => {
      await requirePlatformActorOfAny(request, ACTING);
      const audience = parseOrThrow(platformReachQuerySchema, request.query);
      response.status(200).json({ reach: await merchantReach(audience) });
    })
  );
  app.get(
    "/platform/targets",
    asyncRoute(async (request, response) => {
      await requirePlatformActorOfAny(request, ACTING);
      const { kind, q } = parseOrThrow(platformTargetsQuerySchema, request.query);
      response.status(200).json({ targets: await platformTargets(kind, q) });
    })
  );
}
