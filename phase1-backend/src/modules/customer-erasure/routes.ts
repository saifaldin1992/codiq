/**
 * ق-420 — «حذف حسابي»: the owner of an account deletes it, in the market or in one store. His own
 * session and his password; an account that never had one (a guest, or one the partner app opened)
 * is deleted by its session.
 *
 *   shopper   POST /market/me/erase
 *   customer  POST /store/:storeSlug/account/erase
 */
import type { Express, Request } from "express";
import { HttpError } from "../../auth/auth.errors.js";
import { config } from "../../config.js";
import { dbForStore } from "../../db/tenant-router.js";
import {
  asyncRoute,
  customerCookieName,
  requireStorefrontCustomer,
  requireTrustedWriteOrigin,
  storefrontCookiePath,
} from "../../http/shared.js";
import { parseOrThrow } from "../../http/validate.js";
import { proveOwnPassword } from "../../services/own-password.js";
import { clearShopperCookie, requireShopper } from "../market-account/shopper-auth.js";
import { eraseShopper, eraseStoreCustomer } from "./erase.js";
import { eraseAccountSchema } from "./schema.js";

async function confirmed(
  request: Request,
  kind: "shopper" | "customer",
  account: { id: string; passwordHash: string | null }
) {
  const { password } = parseOrThrow(eraseAccountSchema, request.body ?? {});
  if (account.passwordHash === null) return;
  if (!password)
    throw new HttpError(422, "PASSWORD_REQUIRED", "اكتب كلمة مرور حسابك لتأكيد الحذف.");
  await proveOwnPassword({ kind, id: account.id, passwordHash: account.passwordHash }, password);
}

export function registerCustomerErasureRoutes(app: Express) {
  app.post(
    "/market/me/erase",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { shopper } = await requireShopper(request);
      await confirmed(request, "shopper", shopper);
      await eraseShopper(shopper.id);
      clearShopperCookie(response);
      response.status(200).json({ erased: true });
    })
  );

  app.post(
    "/store/:storeSlug/account/erase",
    asyncRoute(async (request, response) => {
      requireTrustedWriteOrigin(request);
      const { store, customer } = await requireStorefrontCustomer(request);
      const db = await dbForStore(store.id);
      const { passwordHash } = await db.customer.findUniqueOrThrow({
        where: { id: customer.id },
        select: { passwordHash: true },
      });
      await confirmed(request, "customer", { id: customer.id, passwordHash });
      await eraseStoreCustomer(store.id, customer.id);
      response.clearCookie(customerCookieName(store.slug), {
        httpOnly: true,
        sameSite: "lax",
        secure: config.cookieSecure,
        path: storefrontCookiePath(store.slug),
      });
      response.status(200).json({ erased: true });
    })
  );
}
