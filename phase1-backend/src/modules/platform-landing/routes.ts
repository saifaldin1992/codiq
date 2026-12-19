/**
 * Ideas study ع-13 — the landing page's own words.
 *
 *   owner    GET/POST /platform/testimonials · PUT/DELETE /platform/testimonials/:testimonialId
 *            (brand.manage, as the legal pages)
 *   visitor  GET /public/landing — the published testimonials and the live numbers worth saying
 */
import type { Express, Request } from "express";
import { requirePlatformActor } from "../../auth/platform-permissions.js";
import { asyncRoute, cachePublicStorefront, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { testimonialParamsSchema, testimonialSchema } from "./schema.js";
import {
  createTestimonial,
  deleteTestimonial,
  listTestimonials,
  publicLanding,
  updateTestimonial,
} from "./service.js";

const owner = (request: Request) => requirePlatformActor(request, "brand.manage");
const idOf = (request: Request) =>
  parseOrThrow(testimonialParamsSchema, request.params).testimonialId;

export function registerPlatformLandingRoutes(app: Express) {
  app.get(
    "/public/landing",
    asyncRoute(async (_request, response) => {
      const landing = await publicLanding();
      cachePublicStorefront(response);
      response.status(200).json(landing);
    })
  );
  app.get(
    "/platform/testimonials",
    asyncRoute(async (request, response) => {
      await owner(request);
      response.status(200).json(await listTestimonials());
    })
  );
  app.post(
    "/platform/testimonials",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      const input = parseOrThrow(testimonialSchema, request.body ?? {});
      response.status(201).json(await createTestimonial(input));
    })
  );
  app.put(
    "/platform/testimonials/:testimonialId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      const input = parseOrThrow(testimonialSchema, request.body ?? {});
      response.status(200).json(await updateTestimonial(idOf(request), input));
    })
  );
  app.delete(
    "/platform/testimonials/:testimonialId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await owner(request);
      await deleteTestimonial(idOf(request));
      response.status(204).end();
    })
  );
}
