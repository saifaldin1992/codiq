/** ق-498, ق-514 — a sale reversed by the owner's hand: what it would take back, then the act. */
import type { Express } from "express";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import {
  createManualReturnAdjustment,
  previewReturnAdjustment,
} from "../../services/finance.service.js";
import { createReturnAdjustmentSchema } from "../schemas/platform.schema.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../shared.js";
import { parseOrThrow } from "../validate.js";

export function registerPlatformAdjustmentRoutes(app: Express) {
  app.get(
    "/platform/finance/adjustments/preview",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "finance.settle");
      const named = parseOrThrow(createReturnAdjustmentSchema.omit({ note: true }), request.query);
      response.status(200).json({ preview: await previewReturnAdjustment(named) });
    })
  );
  app.post(
    "/platform/finance/adjustments",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "finance.settle");
      const body = parseOrThrow(createReturnAdjustmentSchema, request.body ?? {});
      response.status(201).json({
        entry: await createManualReturnAdjustment(actor, body),
      });
    })
  );
}
