/**
 * ق-570 — an order whose customer agreed that Meta be told of it. His browser says so with the
 * order itself, in a header of its own; without it nothing about him is read, kept or sent.
 */
import { isIP } from "node:net";
import type { Request } from "express";
import { dbForStoreWrite } from "../../db/tenant-router.js";
import { clientIp } from "../../http/client-ip.js";
import { readCookie } from "../../http/session-cookie.js";
import { logger } from "../../logging/logger.js";
import { metaPurchasesAccess } from "../../services/meta-purchases-access.js";
import type { BrowserTrace } from "./events.js";
import { tellDue } from "./tell.js";

const AGREED = "codiq-ad-consent";
/** A replayed press answers with its order; one this old was told of, or never will be. */
const FRESH_MS = 24 * 60 * 60 * 1000;
/** Meta's own cookies, as its pixel writes them: fb.1.<time>.<id>. */
const META_COOKIE = /^fb\.\d\.\d{10,16}\.[\w.-]{1,500}$/;

function traceOf(request: Request): BrowserTrace {
  const cookie = (name: string) => {
    const value = readCookie(request, name);
    return value && META_COOKIE.test(value) ? value : undefined;
  };
  const ip = clientIp(request);
  return {
    ip: isIP(ip) ? ip : undefined,
    agent: request.get("user-agent")?.slice(0, 500),
    fbp: cookie("_fbp"),
    fbc: cookie("_fbc"),
  };
}

/** Never refuses an order, and never delays it for Meta: only for the row that remembers. */
export async function tellMetaOfPurchase(
  request: Request,
  storeId: string,
  order: { id: string; createdAt: Date }
) {
  if (request.get(AGREED) !== "yes") return;
  if (Date.now() - order.createdAt.getTime() > FRESH_MS) return;
  try {
    if (!(await metaPurchasesAccess(storeId))) return;
    const db = await dbForStoreWrite(storeId);
    const row = { orderId: order.id, storeId, browser: traceOf(request) };
    const data = [{ ...row, nextAttemptAt: new Date() }];
    await db.metaPurchase.createMany({ data, skipDuplicates: true });
  } catch (error) {
    logger.warn("meta_purchase.not_kept", { err: error });
    return;
  }
  void tellDue(storeId, order.id).catch((error) =>
    logger.warn("meta_purchase.tell_failed", { err: error })
  );
}
