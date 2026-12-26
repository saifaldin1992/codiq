/**
 * ق-515 — the code step of a store's checkout, and the page a number's owner opens from the
 * message about an order placed in his name (services/phone-codes).
 */
import type { Express } from "express";
import { normalizePhone } from "../../auth/identity.js";
import { dbForStore } from "../../db/tenant-router.js";
import { limitCodes } from "../../http/customer-limits.js";
import { deviceToken, rememberDevice } from "../../http/phone-gate.js";
import {
  asyncRoute,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import {
  CODE_MINUTES,
  readCode,
  RESEND_SECONDS,
  sendCode,
} from "../../services/phone-codes/codes.js";
import { knownDevice } from "../../services/phone-codes/devices.js";
import { answerForNumber, orderInHisName } from "../../services/phone-codes/number-owner.js";
import { codeSender } from "../../services/phone-codes/provider.js";
import { ownerAnswerSchema, ownerLinkSchema, readCodeSchema, sendCodeSchema } from "./schema.js";

async function storeName(storeId: string) {
  const db = await dbForStore(storeId);
  const row = await db.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true } });
  return row.name;
}

export function registerPhoneCodeRoutes(app: Express) {
  registerCodeStep(app);
  registerNumberOwner(app);
}

function registerCodeStep(app: Express) {
  // Answers the step the page shows next: «code» — type it; «channel» — it could not be sent this
  // way, try the other; «none» — nothing to type, the order goes as it is.
  app.post(
    "/store/:storeSlug/phone-codes",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const { phone: typed, channel } = parseOrThrow(sendCodeSchema, request.body ?? {});
      const phone = normalizePhone(typed);
      const answer = (step: "code" | "channel" | "none") =>
        response
          .status(200)
          .json({ step, minutes: CODE_MINUTES, resendAfterSeconds: RESEND_SECONDS });
      if (!codeSender() || (await knownDevice(store.id, phone, deviceToken(request)))) {
        answer("none");
        return;
      }
      await limitCodes(request, "phone_code", "send");
      const asked = { place: { storeId: store.id }, purpose: "order" as const, to: phone };
      const signedBy = await storeName(store.id);
      if (await sendCode({ ...asked, signedBy }, channel)) answer("code");
      else answer(channel === "whatsapp" ? "channel" : "none");
    })
  );
  app.post(
    "/store/:storeSlug/phone-codes/verify",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await limitCodes(request, "phone_code_read", "read");
      const { phone: typed, code } = parseOrThrow(readCodeSchema, request.body ?? {});
      const phone = normalizePhone(typed);
      await readCode({ place: { storeId: store.id }, purpose: "order", to: phone }, code);
      await rememberDevice(request, response, { storeId: store.id, phone });
      response.status(200).json({ confirmed: true });
    })
  );
}

function registerNumberOwner(app: Express) {
  // The link's token travels in the body: a secret in a path lands in logs.
  app.post(
    "/store/:storeSlug/number-orders/view",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await limitCodes(request, "number_order", "read");
      const { token } = parseOrThrow(ownerLinkSchema, request.body ?? {});
      const { id: _id, ...order } = await orderInHisName(store.id, token);
      response.status(200).json({ storeName: await storeName(store.id), order });
    })
  );
  app.post(
    "/store/:storeSlug/number-orders/answer",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await limitCodes(request, "number_order", "read");
      const { token, answer } = parseOrThrow(ownerAnswerSchema, request.body ?? {});
      const state = await answerForNumber(store.id, token, answer, deviceToken(request));
      response.status(200).json({ state });
    })
  );
}
