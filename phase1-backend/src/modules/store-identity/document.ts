/** ق-289 — seen, then deleted: a merchant's document leaves the row and the bucket together. */
import type { Response } from "express";
import { logger } from "../../logging/logger.js";
import { deleteMarketImageObjects } from "../../services/product-image-storage.service.js";

/** What a request's row holds of the document once the request is answered: nothing. */
export const DOCUMENT_GONE = { documentNumber: null, objectKey: null, contentType: null } as const;

/** Shown to the owner and cached nowhere: deleted at the decision, it must not outlive it. */
export function showDocument(
  response: Response,
  document: { contentType: string; bytes: Uint8Array }
) {
  response.setHeader("cache-control", "no-store");
  response.setHeader("content-disposition", "inline");
  response.status(200).contentType(document.contentType).send(Buffer.from(document.bytes));
}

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
