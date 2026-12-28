/** ق-559 — the worker's pass: the day has come, so what the plan has no room for is put away. */
import { prisma } from "../../db/prisma.js";
import { logger } from "../../logging/logger.js";
import { subscriptionTerms } from "../entitlement/terms.js";
import { ENOUGH_FOR_ALL_HE_HAS, fitToRoom } from "./apply.js";
import { choiceOf, forgetChoice } from "./choice.js";
import { roomIn } from "./room.js";

const BATCH = 200;

/** One merchant; a move made meanwhile, or another pass, wins over it. */
const fitOne = (id: string, merchantId: string, now: Date) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.merchantSubscription.updateMany({
      where: { id, status: "active", fitsOn: { lte: now } },
      data: { fitsOn: null },
    });
    if (!count) return;
    const room = await roomIn(tx, (await subscriptionTerms(tx, id, now)).current.limits);
    await fitToRoom(tx, merchantId, { room, chosen: await choiceOf(tx, merchantId), now });
    await forgetChoice(tx, merchantId);
  }, ENOUGH_FOR_ALL_HE_HAS);

export async function fitDuePlans(now: Date = new Date()) {
  let [fitted, after] = [0, "00000000-0000-0000-0000-000000000000"];
  for (;;) {
    const due = await prisma.merchantSubscription.findMany({
      where: { status: "active", fitsOn: { lte: now }, id: { gt: after } },
      orderBy: { id: "asc" },
      take: BATCH,
      select: { id: true, merchantId: true },
    });
    for (const { id, merchantId } of due) {
      after = id;
      try {
        await fitOne(id, merchantId, now);
        fitted += 1;
      } catch (error) {
        // One merchant's failure does not stop the others; his day is still written.
        logger.error("job.row_failed", { job: "plan-fit", merchantId, err: error });
      }
    }
    if (due.length < BATCH) return fitted;
  }
}
