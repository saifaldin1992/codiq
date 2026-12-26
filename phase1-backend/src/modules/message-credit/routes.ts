/**
 * ق-516, ق-517 — «رصيد الرسائل»: the merchant (and his accountant) reads what is left and where it
 * went; whoever manages the plans adds to it once the money has come; the prices are the owner's
 * alone to write.
 */
import type { Express } from "express";
import { requireMerchantContext } from "../../auth/merchant-context.js";
import {
  requirePlatformActor,
  requirePlatformOwnerActor,
} from "../../auth/platform-permissions.js";
import { asyncRoute, requireTrustedWriteOrigin } from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { creditEntries } from "../../services/message-credit/entries.js";
import { creditSettings, writeCreditSettings } from "../../services/message-credit/settings.js";
import { addCredit, recentTopups } from "../../services/message-credit/topups.js";
import { merchantCreditView, merchantsCredit } from "../../services/message-credit/view.js";
import {
  entriesQuerySchema,
  merchantsQuerySchema,
  settingsSchema,
  topupSchema,
  topupsQuerySchema,
} from "./schema.js";

export function registerMessageCreditRoutes(app: Express) {
  registerMerchantReads(app);
  registerOwnerReads(app);
  registerOwnerWrites(app);
}

function registerMerchantReads(app: Express) {
  app.get(
    "/merchant/message-credit",
    asyncRoute(async (request, response) => {
      const { merchantId } = await requireMerchantContext(request, "merchant.finance.view");
      response.status(200).json(await merchantCreditView(merchantId));
    })
  );
  app.get(
    "/merchant/message-credit/entries",
    asyncRoute(async (request, response) => {
      const { merchantId } = await requireMerchantContext(request, "merchant.finance.view");
      const query = parseOrThrow(entriesQuerySchema, request.query);
      response.status(200).json(await creditEntries(merchantId, query));
    })
  );
}

function registerOwnerReads(app: Express) {
  app.get(
    "/platform/message-credit",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "plans.manage");
      response.status(200).json({ settings: await creditSettings() });
    })
  );
  app.get(
    "/platform/message-credit/merchants",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "plans.manage");
      const query = parseOrThrow(merchantsQuerySchema, request.query);
      response.status(200).json(await merchantsCredit(query));
    })
  );
  app.get(
    "/platform/message-credit/topups",
    asyncRoute(async (request, response) => {
      await requirePlatformActor(request, "plans.manage");
      const query = parseOrThrow(topupsQuerySchema, request.query);
      response.status(200).json(await recentTopups(query));
    })
  );
}

function registerOwnerWrites(app: Express) {
  app.post(
    "/platform/message-credit/topups",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { actor } = await requirePlatformActor(request, "plans.manage");
      const sale = parseOrThrow(topupSchema, request.body ?? {});
      response.status(201).json(await addCredit(actor, sale));
    })
  );
  app.put(
    "/platform/message-credit/settings",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const actor = await requirePlatformOwnerActor(request);
      const settings = parseOrThrow(settingsSchema, request.body ?? {});
      response.status(200).json({ settings: await writeCreditSettings(actor, settings) });
    })
  );
}
