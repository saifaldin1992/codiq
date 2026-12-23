/** ق-289 — seen, then deleted: a merchant's document leaves the row and the bucket together. */
import { logger } from "../../logging/logger.js";
import { deleteMarketImageObjects } from "../../services/product-image-storage.service.js";

/** What a request's row holds of the document once the request is answered: nothing. */
export const DOCUMENT_GONE = { documentNumber: null, objectKey: null, contentType: null } as const;

/** Called once the row no longer names it. */
export async function removeDocument(objectKey: string | null) {
  if (!objectKey) return;
  await deleteMarketImageObjects([objectKey]).catch((error: unknown) =>
    // the key is logged so the object can be removed by hand
    logger.error("identity.document_delete_failed", {
      objectKey,
      error: error instanceof Error ? error.message : String(error),
    })
  );
}
