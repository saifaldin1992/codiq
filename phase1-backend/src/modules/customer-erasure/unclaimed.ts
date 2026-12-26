/**
 * ق-518 (ق-389) — a number typed in the market and never confirmed is not held for ever.
 *
 *   by itself   after seven days, when the account confirmed nothing — neither the number nor an
 *               address — and has nothing in it;
 *   the owner   at once, for a number not confirmed whose account has nothing in it, after he made
 *               sure whose it is.
 *
 * The account is deleted as its holder would delete it (erase.ts), and the number is free.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import type { PlatformActor } from "../../auth/platform-permissions.js";
import { dbForMarket } from "../../db/tenant-router.js";
import { ERASED_NAME } from "../../services/erased-name.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import { eraseShopper } from "./erase.js";

const DAYS = 7;
const A_PASS = 200;
export const UNCLAIMED_SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Of `shoppers s`: the number is not known to be his, and he bought and is owed nothing. */
export const FREEABLE = Prisma.sql`
  s.erased_at IS NULL AND s.phone_verified_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM shopper_partner_links l WHERE l.shopper_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM market_payments p WHERE p.shopper_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM wheel_wins w WHERE w.shopper_id = s.id AND w.status = 'shipping')
  AND NOT EXISTS (SELECT 1 FROM customers c JOIN store_orders o ON o.customer_id = c.id
                   WHERE c.shopper_id = s.id)`;
const UNCLAIMED = Prisma.sql`
  s.email_verified_at IS NULL
  AND s.created_at < now() - make_interval(days => ${DAYS}::int) AND ${FREEABLE}`;

export async function freeUnclaimedNumbers() {
  const due = await dbForMarket().$queryRaw<{ id: string }[]>`
    SELECT s.id FROM shoppers s WHERE ${UNCLAIMED} ORDER BY s.created_at LIMIT ${A_PASS}`;
  let numbersFreed = 0;
  // Asked again under the row's lock: he may confirm while this runs.
  for (const { id } of due) if (await eraseShopper(id, { onlyIf: UNCLAIMED })) numbersFreed += 1;
  return { numbersFreed };
}

export async function freeNumber(actor: PlatformActor, phone: string) {
  const shopper = await dbForMarket().shopper.findUnique({
    where: { phoneNormalized: phone },
    select: { id: true },
  });
  const freed =
    shopper !== null &&
    (await eraseShopper(shopper.id, {
      onlyIf: FREEABLE,
      record: (tx) =>
        recordPlatformAuditEvent(tx, {
          ...{ entityType: "shopper", entityId: shopper.id, entityLabel: ERASED_NAME },
          ...{ action: "market_number_freed", actor },
        }),
    }));
  if (!freed)
    throw new HttpError(
      409,
      "NUMBER_NOT_FREEABLE",
      "لا يُحرَّر هذا الرقم: أكّده صاحبه، أو على حسابه طلبات. وصاحب الرقم يستعيد حسابه برمز."
    );
}
