/**
 * ق-332 — GET /public/status: the status page's one read. Cached briefly (never stale) so a crowd
 * checking during an outage does not become the outage; 503 when the database is down, so an
 * uptime checker pointed here sees the same thing a person does.
 */
import type { Express } from "express";
import { asyncRoute } from "../../http/shared.js";
import { platformStatus } from "./service.js";

export function registerStatusRoutes(app: Express) {
  app.get(
    "/public/status",
    asyncRoute(async (_request, response) => {
      const status = await platformStatus();
      // Short, and never stale: the storefront header lets a copy be served five minutes old
      // while it refreshes — the wrong five minutes to be wrong about an outage.
      response.setHeader("cache-control", "public, max-age=15, s-maxage=30");
      const databaseDown = status.components.some(
        (part) => part.code === "database" && part.verdict === "down"
      );
      response.status(databaseDown ? 503 : 200);
      response.json(status);
    })
  );
}
