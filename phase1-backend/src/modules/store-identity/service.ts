/**
 * Ideas study ل-6 (ق-289) — who runs the store, seen by the platform: the condition for staying
 * in the market. Not the «موثّق» badge (MD-6), which is earned by performance.
 *
 * The merchant sends one photo of a document (and its number, when it has one). The owner looks
 * at it and decides; the decision DELETES the photo and the number — the platform keeps the
 * trace (which kind of document, who decided, when), never the document (ق-289). A listed store
 * has 30 days to be verified (`identity-sweep.ts` hides it from the market after them); the
 * approval that comes later brings it back by itself.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk, dbForStoreWrite } from "../../db/tenant-router.js";
import { logger } from "../../logging/logger.js";
import {
  deleteMarketImageObjects,
  getStoreLogoBytes,
  putMarketImage,
} from "../../services/product-image-storage.service.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import type { IdentityDecisionInput, IdentitySubmitInput } from "./schema.js";

/** How long a listed store may stay in the market before its identity is verified. */
const IDENTITY_GRACE_DAYS = 30;
export const identityDueFrom = (listedAt: Date) =>
  new Date(listedAt.getTime() + IDENTITY_GRACE_DAYS * 24 * 60 * 60 * 1000);

const notFound = (): never => {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "طلب التوثيق غير موجود.");
};

/** What the merchant's card shows: verified or not, the days left, and his request's fate. */
export async function storeIdentity(storeId: string) {
  const store = await prisma.store.findUniqueOrThrow({
    where: { id: storeId },
    select: {
      identityVerifiedAt: true,
      identityDocumentKind: true,
      identityDueAt: true,
      marketStatus: true,
      marketHiddenUnverified: true,
      identityRequests: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          documentKind: true,
          status: true,
          decisionNote: true,
          decidedAt: true,
          createdAt: true,
        },
      },
    },
  });
  const { identityRequests, ...rest } = store;
  return { ...rest, graceDays: IDENTITY_GRACE_DAYS, latestRequest: identityRequests[0] ?? null };
}

export async function submitIdentity(
  storeId: string,
  input: IdentitySubmitInput,
  file: Express.Multer.File | undefined
) {
  if (!file) throw new HttpError(422, "IMAGE_REQUIRED", "أرفق صورة واضحة للوثيقة.");
  const current = await storeIdentity(storeId);
  if (current.identityVerifiedAt)
    throw new HttpError(409, "IDENTITY_ALREADY_VERIFIED", "متجرك موثَّق بالفعل.");
  if (current.latestRequest?.status === "pending")
    throw new HttpError(409, "IDENTITY_REQUEST_PENDING", "طلبك قيد المراجعة بالفعل.");
  const stored = await putMarketImage("identity", file);
  try {
    const db = await dbForStoreWrite(storeId);
    const request = await db.storeIdentityRequest.create({
      data: {
        storeId,
        documentKind: input.documentKind,
        documentNumber: input.documentNumber ?? null,
        objectKey: stored.objectKey,
        contentType: stored.contentType,
      },
      select: { id: true, documentKind: true, status: true, createdAt: true },
    });
    return { request };
  } catch (error) {
    await deleteMarketImageObjects([stored.objectKey]).catch(() => undefined);
    // two submissions at once: the partial unique index lets one through
    if ((error as { code?: string }).code === "P2002")
      throw new HttpError(409, "IDENTITY_REQUEST_PENDING", "طلبك قيد المراجعة بالفعل.");
    throw error;
  }
}

/** The owner opens the document; it exists only while the request waits. */
export async function identityDocument(requestId: string) {
  const row = await dbForPlatformDesk().storeIdentityRequest.findUnique({
    where: { id: requestId },
    select: { objectKey: true, contentType: true },
  });
  if (!row?.objectKey || !row.contentType) return notFound();
  return { contentType: row.contentType, bytes: await getStoreLogoBytes(row.objectKey) };
}

type DecisionRow = {
  id: string;
  storeId: string;
  documentKind: string;
  objectKey: string | null;
  store: { name: string; slug: string; marketHiddenUnverified: boolean };
};

async function readPending(requestId: string): Promise<DecisionRow> {
  const row = await dbForPlatformDesk().storeIdentityRequest.findFirst({
    where: { id: requestId, status: "pending" },
    select: {
      id: true,
      storeId: true,
      documentKind: true,
      objectKey: true,
      store: { select: { name: true, slug: true, marketHiddenUnverified: true } },
    },
  });
  return row ?? notFound();
}

/** Approval verifies the store (and brings it back to the market if the sweep hid it). */
function approvalWrites(row: DecisionRow, ownerId: string, now: Date) {
  return {
    identityVerifiedAt: now,
    identityVerifiedByOwnerId: ownerId,
    identityDocumentKind: row.documentKind,
    ...(row.store.marketHiddenUnverified
      ? {
          marketStatus: "listed",
          marketStatusAt: now,
          marketStatusNote: null,
          marketHiddenUnverified: false,
        }
      : {}),
  };
}

export async function decideIdentity(
  requestId: string,
  input: IdentityDecisionInput,
  ownerId: string
) {
  const row = await readPending(requestId);
  const now = new Date();
  const approved = input.decision === "approve";
  await prisma.$transaction(async (tx) => {
    // the status test in the WHERE: two decisions at once cannot both win
    const moved = await tx.storeIdentityRequest.updateMany({
      where: { id: row.id, status: "pending" },
      data: {
        status: approved ? "approved" : "rejected",
        decisionNote: input.note ?? null,
        decidedAt: now,
        decidedByOwnerId: ownerId,
        // seen, then deleted (ق-289): the document leaves with the decision
        documentNumber: null,
        objectKey: null,
        contentType: null,
      },
    });
    if (moved.count === 0) notFound();
    const store = { id: row.storeId };
    if (approved) await tx.store.update({ where: store, data: approvalWrites(row, ownerId, now) });
    await recordPlatformAuditEvent(tx, {
      entityType: "store",
      entityId: row.storeId,
      entityLabel: `${row.store.name} (${row.store.slug})`,
      action: "store_status_changed",
      actor: { kind: "platform_owner", id: ownerId },
      metadata: {
        scope: "identity_verification",
        decision: input.decision,
        documentKind: row.documentKind,
        note: input.note ?? null,
        backToMarket: approved && row.store.marketHiddenUnverified,
      },
    });
  });
  if (row.objectKey)
    await deleteMarketImageObjects([row.objectKey]).catch((error: unknown) =>
      // the row no longer names it; the key is logged so the object can be removed by hand
      logger.error("identity.document_delete_failed", {
        objectKey: row.objectKey,
        error: error instanceof Error ? error.message : String(error),
      })
    );
  return { requestId: row.id, status: approved ? "approved" : "rejected" };
}
