/**
 * What a store may upload as a reel right now: at most MAX_PENDING_PER_STORE waiting for review,
 * and the bytes within the plan's storage, the same meter the store's images are charged to.
 */
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import { assertWithinPlanLimit } from "../../services/entitlement.service.js";
import { dbForStore } from "../../db/tenant-router.js";

const MAX_PENDING_PER_STORE = 10;

export async function assertReelUploadAllowed(storeId: string, totalBytes: number) {
  if (
    (await (
      await dbForStore(storeId)
    ).marketReel.count({ where: { storeId, status: "pending" } })) >= MAX_PENDING_PER_STORE
  ) {
    throw new HttpError(
      409,
      "REEL_QUEUE_FULL",
      `لديك ${MAX_PENDING_PER_STORE} مقاطع بانتظار المراجعة. انتظر قرار المراجعة أوّلاً.`
    );
  }
  // A reel is stored in the merchant's bucket like his images: it is charged to the same meter.
  const owner = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  await assertWithinPlanLimit(
    prisma,
    owner.merchantId,
    "max_image_storage_mb",
    Math.max(1, Math.ceil(totalBytes / (1024 * 1024))),
    "لرفع المقطع"
  );
}
