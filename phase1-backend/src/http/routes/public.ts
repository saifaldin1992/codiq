import { publicContactView, readPlatformContact } from "../../services/platform-contact.service.js";
import type { Express } from "express";
import { loginDemoMerchantGuest } from "../../auth/auth.service.js";
import { config } from "../../config.js";
import { prisma } from "../../db/prisma.js";
import {
  recordUnsubscribe,
  verifyUnsubscribeToken,
} from "../../notifications/messaging-compliance.service.js";
import { publicPlans, signUpMerchant } from "../../services/registration.service.js";
import { storeLinkState } from "../../services/store-link.js";
import { storeForHost } from "../../services/store-host.service.js";
import { consumeStorefrontRateLimit } from "../../services/storefront.service.js";
import { registerMerchantSchema } from "../schemas/registration.schema.js";
import { parseOrThrow } from "../validate.js";
import {
  asyncRoute,
  cachePublicStorefront,
  requireTrustedWriteOrigin,
  setWebSession,
} from "../shared.js";

import { clientIp } from "../client-ip.js";
export function registerPublicRoutes(app: Express) {
  /**
   * PC-1 — the platform's contact details, for the landing page's footer.
   *
   * PUBLIC and unauthenticated, because the audience is a stranger deciding
   * whether to trust the platform; a contact channel behind a login is not a
   * contact channel. It publishes EXACTLY three fields — `publicContactView`
   * names them one by one rather than spreading the internal record, so the day
   * something private is stored beside them it is not published by accident.
   *
   * Cached at the edge for five minutes with a long `stale-while-revalidate`:
   * these strings change perhaps twice a year, the landing is under a hard speed
   * budget (ق-137), and the worst case of a stale answer is a footer that catches
   * up on the next load. `readPlatformContact` additionally memoizes in-process,
   * so a burst of visitors is one query rather than one query each.
   */
  app.get(
    "/public/contact",
    asyncRoute(async (_request, response) => {
      const contact = await readPlatformContact();
      response.setHeader("cache-control", "public, max-age=300, stale-while-revalidate=86400");
      response.status(200).json({ contact: publicContactView(contact) });
    })
  );
  app.get(
    "/public/plans",
    asyncRoute(async (_request, response) => {
      const offered = await publicPlans();
      cachePublicStorefront(response);
      response.status(200).json(offered);
    })
  );
  app.get(
    "/public/store-for-host",
    asyncRoute(async (request, response) => {
      const found = await storeForHost(request.query.host);
      cachePublicStorefront(response);
      response.status(200).json(found);
    })
  );
  app.post(
    "/public/merchants/register",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await consumeStorefrontRateLimit({
        scope: "merchant_self_register",
        rawKey: clientIp(request),
        limit: 6,
        windowMs: 10 * 60 * 1000,
      });
      const input = parseOrThrow(registerMerchantSchema, request.body ?? {});
      const { answer, accessToken } = await signUpMerchant(input);
      if (accessToken) setWebSession(response, accessToken);
      response.status(201).json(answer);
    })
  );
  // ق-501: the sign-up form asks as he types whether the link is free, and for one like it if not.
  app.get(
    "/public/store-links/:slug",
    asyncRoute(async (request, response) => {
      await consumeStorefrontRateLimit({
        scope: "store_link_check",
        rawKey: clientIp(request),
        limit: 240,
        windowMs: 10 * 60 * 1000,
      });
      response.setHeader("cache-control", "no-store");
      response.status(200).json(await storeLinkState(request.params.slug));
    })
  );

  // P27-7: the client reads the demo flag from the server instead of guessing from
  // the hostname, so the banner is right in every environment. Always registered —
  // it answers {demo:false} outside the demo environment.
  app.get("/public/demo-status", (_request, response) => {
    cachePublicStorefront(response);
    response.status(200).json({ demo: config.demoMode });
  });
  // P27-7: one-click guest entry. Registered ONLY in the demo environment, so in
  // staging and production this path does not exist at all (404 from the SPA
  // fallback, never a 403 that would confirm the feature).
  if (config.demoMode) {
    app.post(
      "/public/demo-login",
      asyncRoute(async (request, response) => {
        requireTrustedWriteOrigin(request);
        // Reuses the existing storefront limiter so a scripted client cannot mint
        // demo sessions in bulk; the window matches the dashboard-login buckets.
        await consumeStorefrontRateLimit({
          scope: "demo_guest_login",
          rawKey: clientIp(request),
          limit: 30,
          windowMs: 10 * 60 * 1000,
        });
        const session = await loginDemoMerchantGuest();
        setWebSession(response, session.accessToken);
        response.status(200).json(session);
      })
    );
  }

  /**
   * PG-3 — unsubscribe. No session, by design: the recipient of an unwanted
   * email is exactly the person least likely to have an account, and demanding
   * one is how a working unsubscribe link becomes a decorative one.
   *
   * The token is an HMAC over (storeId, email) and grants nothing but the right
   * to stop this store's marketing to this address.
   *
   * GET describes; POST acts. A mail client that pre-fetches links must not be
   * able to unsubscribe someone who never clicked, and a GET that mutates is
   * exactly that bug. The inbox's own button posts here too (List-Unsubscribe, RFC 8058), and a
   * mail app that opens the address instead is shown the page.
   */
  app.get(
    "/public/unsubscribe/:token",
    asyncRoute(async (request, response) => {
      await consumeStorefrontRateLimit({
        scope: "unsubscribe_view",
        rawKey: clientIp(request),
        limit: 60,
        windowMs: 10 * 60 * 1000,
      });
      const { token } = request.params;
      const { storeId, emailNormalized } = verifyUnsubscribeToken(token);
      if (request.accepts(["json", "html"]) === "html")
        return response.redirect(303, `/unsubscribe/${encodeURIComponent(token!)}`);
      // The page shows the address the token was minted for: nobody else's copy.
      response.setHeader("cache-control", "private, no-store");
      const [store, existing] = await Promise.all([
        prisma.store.findUnique({ where: { id: storeId }, select: { name: true } }),
        prisma.notificationUnsubscribe.findUnique({
          where: { storeId_emailNormalized: { storeId, emailNormalized } },
          select: { unsubscribedAt: true },
        }),
      ]);
      response.status(200).json({
        storeName: store?.name ?? null,
        email: emailNormalized,
        alreadyUnsubscribed: existing !== null,
        // Said plainly on the page, because the fear that stops people pressing
        // the button is losing their order updates.
        scope: "marketing_only",
      });
    })
  );

  app.post(
    "/public/unsubscribe/:token",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await consumeStorefrontRateLimit({
        scope: "unsubscribe_act",
        rawKey: clientIp(request),
        limit: 30,
        windowMs: 10 * 60 * 1000,
      });
      const { storeId, emailNormalized } = verifyUnsubscribeToken(request.params.token);
      await recordUnsubscribe(storeId, emailNormalized, "link");
      response
        .status(200)
        .json({ unsubscribed: true, email: emailNormalized, scope: "marketing_only" });
    })
  );
}
