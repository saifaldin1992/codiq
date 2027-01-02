/**
 * ق-545, ق-564 (ق-393) — the market is hidden until the platform's owner opens it, and it can be
 * opened once nine verified stores are in it: the ninth tells the owner and opens nothing. Opened,
 * it stays open: a store that leaves does not take a shopper's orders off the site.
 * «Verified» is the owner's word on who the merchant is (ق-289), not the shop's earned mark.
 */
import { HttpError } from "../auth/auth.errors.js";
import { prisma } from "../db/prisma.js";
import { signalOutboxWork } from "../jobs/outbox-signal.js";
import { recordPlatformAuditEvent } from "./platform-audit.service.js";

export const STORES_TO_OPEN = 9;
const OPENED_KEY = "market.opened_at";
const TOLD_KEY = "market.ready_told_at";
const PAGE = "/platform/dashboard/market";
const LOOK_AGAIN_MS = 10_000;

let looked: { at: number; open: boolean } | null = null;

const verifiedInMarket = () =>
  prisma.store.count({
    where: {
      marketStatus: "listed",
      isActive: true,
      status: { notIn: ["suspended", "closed"] },
      merchant: { isActive: true },
      identityVerifiedAt: { not: null },
    },
  });

/** Has the owner opened it: from then on it is open for good. */
export const marketWasOpened = async (): Promise<boolean> =>
  (await prisma.platformSetting.findUnique({ where: { key: OPENED_KEY } })) !== null;

// Tests and a staging server see the market without the owner's word.
const isOpen = async () =>
  process.env.CODIQ_MARKET_OPEN?.trim() === "true" || (await marketWasOpened());

/** For the owner's dashboard: is it open, how many of the nine are in, and may it be opened. */
export async function marketDoor() {
  const [verifiedStores, open] = await Promise.all([verifiedInMarket(), isOpen()]);
  const ready = !open && verifiedStores >= STORES_TO_OPEN;
  return { open, ready, verifiedStores, storesToOpen: STORES_TO_OPEN };
}

export async function marketIsOpen(): Promise<boolean> {
  if (looked && (looked.open || Date.now() - looked.at < LOOK_AGAIN_MS)) return looked.open;
  looked = { at: Date.now(), open: await isOpen() };
  return looked.open;
}

/** The owner opens it. Pressed twice, it was opened once; with fewer than nine, it is refused. */
export async function openMarket(ownerId: string) {
  const { open, ready } = await marketDoor();
  if (!open && !ready)
    throw new HttpError(
      409,
      "MARKET_NOT_READY",
      `يُفتح السوق حين يكون فيه ${STORES_TO_OPEN} متاجر موثّقة.`
    );
  if (ready)
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.platformSetting.createMany({
        data: [{ key: OPENED_KEY, value: new Date().toISOString() }],
        skipDuplicates: true,
      });
      if (count === 0) return;
      await recordPlatformAuditEvent(tx, {
        entityType: "setting",
        entityId: null,
        entityLabel: "السوق",
        action: "setting_changed",
        actor: { kind: "platform_owner", id: ownerId },
        metadata: { setting: "market_open", before: false, after: true },
      });
    });
  looked = null;
  return marketDoor();
}

/** The ninth store is in: every active owner is mailed, once. Safe to ask at any time. */
export async function tellMarketReady() {
  const { ready } = await marketDoor();
  if (!ready) return { told: 0 };
  const told = await prisma.$executeRaw`
    WITH first AS (
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES (${TOLD_KEY}, ${new Date().toISOString()}, now())
      ON CONFLICT DO NOTHING RETURNING key
    )
    INSERT INTO notification_outbox
      (store_id, event_type, recipient_kind, channel, recipient, payload, updated_at)
    SELECT NULL, 'platform.market_ready', 'account', 'email', o.email,
           jsonb_build_object('stores', ${STORES_TO_OPEN}::int, 'path', ${PAGE}::text), now()
      FROM first CROSS JOIN platform_owners o
     WHERE o.is_active`;
  if (told) signalOutboxWork();
  return { told };
}
