/** ق-521 — who is at the counter, by the name the shop knows them by. */
import type { StoreActor } from "../../auth/staff-permissions.js";
import { prisma } from "../../db/prisma.js";

export async function actorName(actor: Pick<StoreActor, "kind" | "id">): Promise<string> {
  const where = { id: actor.id };
  if (actor.kind === "merchant") {
    const merchant = await prisma.merchant.findUnique({ where, select: { ownerName: true } });
    return merchant?.ownerName ?? "";
  }
  const staff = await prisma.staff.findUnique({ where, select: { displayName: true } });
  return staff?.displayName ?? "";
}
