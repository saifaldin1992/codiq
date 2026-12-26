/**
 * ق-519 — the doors of a store's customer beside the number and its password: a code to his
 * number or his email, his email with his password, and confirming the address once he is in.
 */
import type { Express, Request, Response } from "express";
import { normalizePhone } from "../../auth/identity.js";
import { limitCodes, limitSignIn } from "../../http/customer-limits.js";
import { rememberDevice } from "../../http/phone-gate.js";
import {
  asyncRoute,
  clearGuestCartCookie,
  guestCartToken,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
  resolveStorefrontStore,
  setCustomerSession,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { CODE_MINUTES, RESEND_SECONDS } from "../../services/phone-codes/codes.js";
import { mergeGuestCartIntoCustomer } from "../../services/storefront.service.js";
import { askCodeSchema, confirmEmailSchema, emailPasswordSchema, enterSchema } from "./schema.js";
import {
  askForCode,
  askToConfirmEmail,
  confirmEmail,
  enterByCode,
  enterByEmail,
  hisEmail,
  waysIn,
} from "./service.js";

const SENT = { minutes: CODE_MINUTES, resendAfterSeconds: RESEND_SECONDS };

/** Signed in: the cart he filled as a visitor comes with him. */
async function signedIn(
  request: Request,
  response: Response,
  store: { id: string; slug: string },
  { customerId, accessToken }: { customerId: string; accessToken: string }
) {
  setCustomerSession(response, store.slug, accessToken);
  const cart = await mergeGuestCartIntoCustomer(store.id, customerId, guestCartToken(request));
  clearGuestCartCookie(response, store.slug);
  return { accessToken, cart };
}

export function registerCustomerSignInRoutes(app: Express) {
  registerCodeDoor(app);
  registerEmailDoor(app);
}

function registerCodeDoor(app: Express) {
  app.get(
    "/store/:storeSlug/account/ways",
    asyncRoute(async (request, response) => {
      const store = await resolveStorefrontStore(request.params.storeSlug);
      response.setHeader("cache-control", "no-store"); // the last code may have just been spent
      response.status(200).json({ codes: await waysIn(store.id) });
    })
  );
  app.post(
    "/store/:storeSlug/account/code",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await limitCodes(request, "sign_in_code", "send");
      const asked = parseOrThrow(askCodeSchema, request.body ?? {});
      await askForCode(store, asked, asked.by === "phone" ? asked.channel : "email");
      response.status(202).json(SENT);
    })
  );
  app.post(
    "/store/:storeSlug/account/enter",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      await limitCodes(request, "sign_in_code_read", "read");
      const typed = parseOrThrow(enterSchema, request.body ?? {});
      const entered = await enterByCode(store, typed);
      // The code was read on this device: his first order here does not ask for another.
      if (typed.by === "phone")
        await rememberDevice(request, response, {
          ...{ storeId: store.id, phone: normalizePhone(typed.phone) },
        });
      const session = await signedIn(request, response, store, entered);
      response.status(200).json({ ...session, passwordEnded: entered.passwordEnded });
    })
  );
}

function registerEmailDoor(app: Express) {
  app.post(
    "/store/:storeSlug/account/login/email",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const store = await resolveStorefrontStore(request.params.storeSlug);
      const refund = await limitSignIn(request, "customer_login", store.slug, request.body?.email);
      const entered = await enterByEmail(
        store,
        parseOrThrow(emailPasswordSchema, request.body ?? {})
      );
      await refund();
      response.status(200).json(await signedIn(request, response, store, entered));
    })
  );
  app.get(
    "/store/:storeSlug/account/email",
    asyncRoute(async (request, response) => {
      const { store, customer } = await requireStorefrontCustomer(request);
      response.status(200).json(await hisEmail(store.id, customer.id));
    })
  );
  app.post(
    "/store/:storeSlug/account/email/code",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      await askToConfirmEmail(store, customer.email);
      response.status(202).json(SENT);
    })
  );
  app.post(
    "/store/:storeSlug/account/email/confirm",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const { code } = parseOrThrow(confirmEmailSchema, request.body ?? {});
      await confirmEmail(store.id, customer, code);
      response.status(200).json({ confirmed: true });
    })
  );
}
