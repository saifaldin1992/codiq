/**
 * ق-574 — POST /jobs/tick: Cloudflare's clock calls for the scheduled jobs. jobs/tick.ts says how
 * the call is signed. The answer is given at once and the jobs run in the worker process; a job's
 * turn is taken once, so a call that comes twice starts nothing.
 */
import type { Express } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { clockKey } from "../../auth/identity.js";
import { asyncRoute } from "../../http/shared.js";
import { passTick, readTick, TICK_HEADER } from "../../jobs/tick.js";

export function registerJobClockRoutes(app: Express) {
  app.post(
    "/jobs/tick",
    asyncRoute(async (request, response) => {
      const at = readTick(request.header(TICK_HEADER), clockKey);
      if (!at) throw new HttpError(404, "RESOURCE_NOT_FOUND", "العنصر المطلوب غير موجود.");
      if (!passTick(at))
        throw new HttpError(503, "JOBS_NOT_RUNNING", "المهام التلقائيّة لا تعمل الآن.");
      response.status(202).json({ at });
    })
  );
}
