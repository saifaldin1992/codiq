/**
 * ق-529 — the owner's monitoring. Every one of these is the owner's own, not his team's.
 *
 *   GET  /platform/monitoring/light                       the light alone, for his home and his bar
 *   GET  /platform/monitoring/status                     the light, the open faults, the last ended
 *   POST /platform/monitoring/announcements               tell the merchants of an open fault
 *   POST /platform/monitoring/announcements/:id/over      tell them it is over
 *   GET  /platform/monitoring/sign-ins?who=               wrong sign-ins and open devices
 *   POST /platform/monitoring/devices/end-others          every device but this one
 *   POST /platform/monitoring/devices/:sessionId/end      one device
 *   GET  /platform/monitoring/alerts                      his switches, and what he was told
 *   PUT  /platform/monitoring/alerts                      one switch
 *   POST /platform/monitoring/alerts/test                 a test mail
 */
import type { Express } from "express";
import { asyncRoute, requirePlatformOwner, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { consumeStorefrontRateLimit } from "../../services/storefront.service.js";
import { alertsView, sendTestAlert, setAlert } from "./alerts.js";
import { platformLight } from "./cases.js";
import {
  alertSwitchSchema,
  announcedOverSchema,
  announceSchema,
  signInsReadSchema,
} from "./schema.js";
import { endDevices, signInsView } from "./sign-ins.js";
import { announceFault, announceOver, platformStatus } from "./status.js";

export function registerPlatformMonitoringRoutes(app: Express) {
  registerStatus(app);
  registerSignIns(app);
  registerAlerts(app);
}

function registerStatus(app: Express) {
  app.get(
    "/platform/monitoring/light",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      const { colour, about, late, checkedAt } = await platformLight();
      response.status(200).json({ light: { colour, about, late, checkedAt } });
    })
  );
  app.get(
    "/platform/monitoring/status",
    asyncRoute(async (request, response) => {
      await requirePlatformOwner(request);
      response.status(200).json({ status: await platformStatus() });
    })
  );
  app.post(
    "/platform/monitoring/announcements",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId: id } = await requirePlatformOwner(request);
      const body = parseOrThrow(announceSchema, request.body ?? {});
      await announceFault({ kind: "platform_owner", id }, body);
      response.status(201).json({ status: await platformStatus() });
    })
  );
  app.post(
    "/platform/monitoring/announcements/:incidentId/over",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId: id } = await requirePlatformOwner(request);
      const { message } = parseOrThrow(announcedOverSchema, request.body ?? {});
      await announceOver({ kind: "platform_owner", id }, request.params.incidentId, message);
      response.status(200).json({ status: await platformStatus() });
    })
  );
}

function registerSignIns(app: Express) {
  app.get(
    "/platform/monitoring/sign-ins",
    asyncRoute(async (request, response) => {
      const claims = await requirePlatformOwner(request);
      const { who } = parseOrThrow(signInsReadSchema, request.query);
      response.status(200).json({ signIns: await signInsView(claims, who) });
    })
  );
  app.post(
    "/platform/monitoring/devices/end-others",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      response.status(200).json(await endDevices(await requirePlatformOwner(request), null));
    })
  );
  app.post(
    "/platform/monitoring/devices/:sessionId/end",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const claims = await requirePlatformOwner(request);
      response.status(200).json(await endDevices(claims, request.params.sessionId));
    })
  );
}

function registerAlerts(app: Express) {
  app.get(
    "/platform/monitoring/alerts",
    asyncRoute(async (request, response) => {
      const { subjectId } = await requirePlatformOwner(request);
      response.status(200).json({ alerts: await alertsView(subjectId) });
    })
  );
  app.put(
    "/platform/monitoring/alerts",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId } = await requirePlatformOwner(request);
      const { kind, on } = parseOrThrow(alertSwitchSchema, request.body ?? {});
      await setAlert(subjectId, kind, on);
      response.status(200).json({ alerts: await alertsView(subjectId) });
    })
  );
  app.post(
    "/platform/monitoring/alerts/test",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { subjectId } = await requirePlatformOwner(request);
      const HOUR_MS = 60 * 60 * 1000;
      const bucket = { scope: "alert_test", rawKey: subjectId };
      await consumeStorefrontRateLimit({ ...bucket, limit: 5, windowMs: HOUR_MS });
      await sendTestAlert(subjectId);
      response.status(204).end();
    })
  );
}
