/**
 * Marketplace M4 routes — the shopper's own account. Every route but sign-up, sign-in and the
 * confirmation link requires a shopper session; every write checks its origin.
 */
import multer from "multer";
import type { Express, Request } from "express";
import {
  asyncRoute,
  authenticatedUpload,
  limitUpload,
  requireTrustedWriteOrigin,
  uploadLimits,
} from "../../http/shared.js";
import { clientIp } from "../../http/client-ip.js";
import { parseOrThrow } from "../../http/validate.js";
import { signOut } from "../../services/session.service.js";
import { verifyTypedSession } from "../../auth/identity.js";
import { ADDRESS_CEILING, limitByPhone, limitSignIn } from "../../http/customer-limits.js";
import { consumeStorefrontRateLimit } from "../../services/storefront/rate-limit.js";
import { storeImageConstraints } from "../../services/product-image-storage.service.js";
import {
  clearShopperCookie,
  requireShopper,
  setShopperCookie,
  shopperToken,
} from "./shopper-auth.js";
import {
  avatarBytes,
  createAddress,
  deleteAddress,
  deliveryQuote,
  listAddresses,
  removeAvatar,
  setAvatar,
  setDefaultAddress,
  shopperView,
  updateAddress,
  updateProfile,
} from "./account.service.js";
import {
  confirmShopperEmail,
  loginShopper,
  registerShopper,
  resendEmailConfirmation,
} from "./password-auth.js";
import { CODE_MINUTES, RESEND_SECONDS } from "../../services/phone-codes/codes.js";
import { codeSender } from "../../services/phone-codes/provider.js";
import { readCodeSchema, sendCodeSchema } from "../phone-codes/schema.js";
import { confirmShopperPhone, sendShopperCode } from "./phone.js";
import { recoverByCode, sendRecoveryCode } from "./recover.js";
import {
  addressSchema,
  confirmEmailSchema,
  loginSchema,
  profileSchema,
  recoverSchema,
  recoveryCodeSchema,
  registerSchema,
} from "./schema.js";

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: uploadLimits({ fileSize: storeImageConstraints.maxBytes, files: 1 }),
});

async function guardAvatarUpload(request: Request) {
  requireTrustedWriteOrigin(request);
  const { shopper } = await requireShopper(request);
  await limitUpload("shopper_avatar_upload", shopper.id);
}

const limitRecovery = (request: Request, scope: string) =>
  limitByPhone(request, { scope, place: "market", phone: request.body?.phone, limit: 15 });

export function registerMarketAccountRoutes(app: Express) {
  // ── sign-in ───────────────────────────────────────────────────────────────
  // Sign-up: eight tries for one phone, under the address's ceiling (ق-417).
  app.post(
    "/market/auth/register",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await limitByPhone(request, {
        scope: "market_register",
        place: "market",
        phone: request.body?.phone,
        limit: 8,
      });
      const input = parseOrThrow(registerSchema, request.body ?? {});
      const result = await registerShopper(input);
      setShopperCookie(response, result.token);
      // The token is returned for an app that cannot hold cookies; the browser uses the HttpOnly
      // cookie.
      response.status(201).json({
        shopper: shopperView(result.shopper),
        confirmation: result.confirmation,
        accessToken: result.token,
      });
    })
  );

  // The budget slows guessing, so a correct sign-in gives its try back.
  app.post(
    "/market/auth/login",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const refund = await limitSignIn(request, "market_login", "market", request.body?.phone);
      const input = parseOrThrow(loginSchema, request.body ?? {});
      const result = await loginShopper(input);
      await refund();
      setShopperCookie(response, result.token);
      response
        .status(200)
        .json({ shopper: shopperView(result.shopper), accessToken: result.token });
    })
  );

  // ق-518: «نسيت كلمة المرور» by a code to the number.
  app.post(
    "/market/auth/recovery/code",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await limitRecovery(request, "market_recover_ask");
      const { phone, channel } = parseOrThrow(recoveryCodeSchema, request.body ?? {});
      await sendRecoveryCode(phone, channel);
      response
        .status(200)
        .json({ step: "code", minutes: CODE_MINUTES, resendAfterSeconds: RESEND_SECONDS });
    })
  );
  app.post(
    "/market/auth/recovery",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await limitRecovery(request, "market_recover");
      const result = await recoverByCode(parseOrThrow(recoverSchema, request.body ?? {}));
      setShopperCookie(response, result.token);
      response
        .status(200)
        .json({ shopper: shopperView(result.shopper), accessToken: result.token });
    })
  );

  // The link from the mail. The token travels in the BODY: a secret in a path lands in logs.
  app.post(
    "/market/auth/confirm-email",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await consumeStorefrontRateLimit({
        scope: "market_confirm_email",
        rawKey: clientIp(request),
        limit: ADDRESS_CEILING,
        windowMs: 10 * 60 * 1000,
      });
      const input = parseOrThrow(confirmEmailSchema, request.body ?? {});
      response.status(200).json(await confirmShopperEmail(input.token));
    })
  );

  app.post(
    "/market/me/confirm-email/resend",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response.status(200).json(await resendEmailConfirmation(shopper.id));
    })
  );

  // ق-515: his number, confirmed once for the whole market.
  app.post(
    "/market/me/phone-code",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      const { channel } = parseOrThrow(sendCodeSchema.pick({ channel: true }), request.body ?? {});
      const step = await sendShopperCode(shopper, channel);
      response
        .status(200)
        .json({ step, minutes: CODE_MINUTES, resendAfterSeconds: RESEND_SECONDS });
    })
  );
  app.post(
    "/market/me/phone-code/verify",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      const { code } = parseOrThrow(readCodeSchema.pick({ code: true }), request.body ?? {});
      await confirmShopperPhone(shopper, code);
      response.status(200).json({ confirmed: true });
    })
  );

  app.post(
    "/market/auth/logout",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      await signOut(async () => verifyTypedSession(shopperToken(request) ?? "", "shopper"));
      clearShopperCookie(response);
      response.status(200).json({ signedOut: true });
    })
  );

  // ── profile ───────────────────────────────────────────────────────────────
  // «Who am I?» — nobody, for a visitor carrying no session at all (every
  // anonymous page load asks, and an anonymous visitor is not an error). A
  // session that IS presented must verify, or this is a 401 like anywhere else.
  app.get(
    "/market/me",
    asyncRoute(async (request, response) => {
      if (!shopperToken(request)) {
        // The sign-up page asks for an address only while no code can reach a number.
        response.status(200).json({ shopper: null, codesByPhone: codeSender() !== null });
        return;
      }
      const { shopper } = await requireShopper(request);
      response.status(200).json({ shopper: shopperView(shopper) });
    })
  );

  app.put(
    "/market/me",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response
        .status(200)
        .json(await updateProfile(shopper.id, parseOrThrow(profileSchema, request.body ?? {})));
    })
  );

  app.post(
    "/market/me/avatar",
    authenticatedUpload(guardAvatarUpload, avatarUpload.single("image")),
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response.status(200).json(await setAvatar(shopper.id, request.file));
    })
  );

  app.delete(
    "/market/me/avatar",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response.status(200).json(await removeAvatar(shopper.id));
    })
  );

  app.get(
    "/market/me/avatar",
    asyncRoute(async (request, response) => {
      const { shopper } = await requireShopper(request);
      const avatar = await avatarBytes(shopper.id);
      // Private: the shopper's own picture, cached only by his own browser.
      response.setHeader("cache-control", "private, max-age=86400");
      response.status(200).contentType(avatar.contentType).send(avatar.bytes);
    })
  );

  // ── addresses ─────────────────────────────────────────────────────────────
  app.get(
    "/market/me/addresses",
    asyncRoute(async (request, response) => {
      const { shopper } = await requireShopper(request);
      response.status(200).json(await listAddresses(shopper.id));
    })
  );

  app.post(
    "/market/me/addresses",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response
        .status(201)
        .json(await createAddress(shopper, parseOrThrow(addressSchema, request.body ?? {})));
    })
  );

  app.put(
    "/market/me/addresses/:addressId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response
        .status(200)
        .json(
          await updateAddress(
            shopper,
            request.params.addressId,
            parseOrThrow(addressSchema, request.body ?? {})
          )
        );
    })
  );

  app.delete(
    "/market/me/addresses/:addressId",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response.status(200).json(await deleteAddress(shopper.id, request.params.addressId));
    })
  );

  app.post(
    "/market/me/addresses/:addressId/default",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      response.status(200).json(await setDefaultAddress(shopper.id, request.params.addressId));
    })
  );

  app.get(
    "/market/me/addresses/:addressId/delivery",
    asyncRoute(async (request, response) => {
      const { shopper } = await requireShopper(request);
      const store = typeof request.query.store === "string" ? request.query.store : "";
      response.status(200).json(await deliveryQuote(shopper.id, request.params.addressId, store));
    })
  );
}
