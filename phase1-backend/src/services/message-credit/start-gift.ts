/**
 * ق-540 — the gift for a finished first path (ق-391): codes added to his extra credit by
 * themselves with the last step, once for a merchant whatever stores he opens afterwards. How
 * many is the owner's number; nought gives nothing.
 */
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { creditSettings } from "./settings.js";

export async function giveStartGift(merchantId: string, storeId: string): Promise<void> {
  const entries = dbForPlatformDesk().messageCreditEntry;
  const gift = { merchantId, kind: "start_gift" };
  if (await entries.findFirst({ where: gift, select: { id: true } })) return;
  const { startGiftCodes } = await creditSettings();
  if (startGiftCodes === 0) return;
  // Two screens may read the finished path together: the index keeps one line.
  await entries.createMany({
    data: [{ ...gift, storeId, extraDelta: startGiftCodes }],
    skipDuplicates: true,
  });
}
