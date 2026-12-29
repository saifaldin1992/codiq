/**
 * ق-327 — real visitors' speed.
 *
 *   visitor  POST /public/vitals — one batch from a page, no session; a per-address budget
 *   visitor  POST /public/client-errors — a page crashed: its kind, the boundary, the error type,
 *            and the line of our own code
 *   owner    GET /platform/vitals?days=7 — the 75th percentile per page kind, device and metric
 *            (overview.view)
 */
import type { Express } from "express";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { clientIp } from "../../http/client-ip.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { consumeStorefrontRateLimit } from "../../services/storefront.service.js";
import { clientCrashSchema, vitalsBatchSchema, vitalsReadSchema } from "./schema.js";
import {
  CRASH_BUDGET,
  recordClientCrash,
  recordVitals,
  VITALS_BUDGET,
  vitalsSummary,
} from "./service.js";

export function registerWebVitalsRoutes(app: Express) {
  app.post(
    "/public/vitals",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const batch = parseOrThrow(vitalsBatchSchema, request.body ?? {});
      await consumeStorefrontRateLimit({
        scope: "web_vitals",
        rawKey: clientIp(request),
        ...VITALS_BUDGET,
      });
      await recordVitals(batch);
      response.status(204).end();
    })
  );
  app.post(
    "/public/client-errors",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const crash = parseOrThrow(clientCrashSchema, request.body ?? {});
      await consumeStorefrontRateLimit({
        scope: "client_errors",
        rawKey: clientIp(request),
        ...CRASH_BUDGET,
      });
      await recordClientCrash(crash);
      response.status(204).end();
    })
  );
  app.get(
    "/platform/vitals",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "overview.view");
      const { days } = parseOrThrow(vitalsReadSchema, request.query);
      response.status(200).json(await vitalsSummary(days));
    })
  );
}
