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
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { prisma } from "../../db/prisma.js";
import { tellMarketReady } from "../../services/market-door.js";
import { dbForPlatformDesk, dbForStoreWrite } from "../../db/tenant-router.js";
import {
  deleteMarketImageObjects,
  getStoreLogoBytes,
  putMarketImage,
} from "../../services/product-image-storage.service.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import { DOCUMENT_GONE, removeDocument } from "./document.js";
import type { IdentityDecisionInput, IdentitySubmitInput } from "./schema.js";

/** The kind of a store the owner verified himself. */
const WITHOUT_DOCUMENT = "without_document";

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

type StoreNamed = { name: string; slug: string };

/** Verifies the store, once, and brings it back to the market if the sweep hid it (ق-289). */
async function verifyStore(
  tx: Prisma.TransactionClient,
  storeId: string,
  documentKind: string,
  ownerId: string
) {
  const now = new Date();
  const { count } = await tx.store.updateMany({
    where: { id: storeId, identityVerifiedAt: null },
    data: {
      identityVerifiedAt: now,
      identityVerifiedByOwnerId: ownerId,
      identityDocumentKind: documentKind,
    },
  });
  if (count === 0) throw new HttpError(409, "IDENTITY_ALREADY_VERIFIED", "المتجر موثَّق بالفعل.");
  const back = await tx.store.updateMany({
    where: { id: storeId, marketHiddenUnverified: true },
    data: {
      marketStatus: "listed",
      marketStatusAt: now,
      marketStatusNote: null,
      marketHiddenUnverified: false,
    },
  });
  return { backToMarket: back.count > 0 };
}

const recordDecision = (
  tx: Prisma.TransactionClient,
  store: StoreNamed & { id: string },
  ownerId: string,
  facts: Prisma.InputJsonObject
) =>
  recordPlatformAuditEvent(tx, {
    entityType: "store",
    entityId: store.id,
    entityLabel: `${store.name} (${store.slug})`,
    action: "store_status_changed",
    actor: { kind: "platform_owner", id: ownerId },
    metadata: { scope: "identity_verification", ...facts },
  });

export async function decideIdentity(
  requestId: string,
  input: IdentityDecisionInput,
  ownerId: string
) {
  const row = await dbForPlatformDesk().storeIdentityRequest.findFirst({
    where: { id: requestId, status: "pending" },
    select: {
      id: true,
      storeId: true,
      documentKind: true,
      objectKey: true,
      store: { select: { id: true, name: true, slug: true } },
    },
  });
  if (!row) return notFound();
  const approved = input.decision === "approve";
  const status = approved ? "approved" : "rejected";
  const note = input.note ?? null;
  await prisma.$transaction(async (tx) => {
    // the status test in the WHERE: two decisions at once cannot both win
    const moved = await tx.storeIdentityRequest.updateMany({
      where: { id: row.id, status: "pending" },
      data: {
        ...DOCUMENT_GONE,
        status,
        decisionNote: note,
        decidedAt: new Date(),
        decidedByOwnerId: ownerId,
      },
    });
    if (moved.count === 0) notFound();
    const { backToMarket } = approved
      ? await verifyStore(tx, row.storeId, row.documentKind, ownerId)
      : { backToMarket: false };
    await recordDecision(tx, row.store, ownerId, {
      decision: input.decision,
      documentKind: row.documentKind,
      note,
      backToMarket,
    });
  });
  await removeDocument(row.objectKey);
  if (approved) await tellMarketReady(); // ق-564
  return { requestId: row.id, status };
}

/**
 * ق-434 — the owner verifies a store he knows, with or without a request of its merchant. One that
 * waits is settled with it, and its document goes; the platform's log says there was none.
 */
export async function verifyWithoutDocument(storeId: string, ownerId: string) {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true, name: true, slug: true },
  });
  if (!store) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المتجر غير موجود.");
  const objectKeys = await prisma.$transaction(async (tx) => {
    const waiting = await tx.$queryRaw<{ object_key: string }[]>`
      SELECT object_key FROM store_identity_requests
       WHERE store_id = ${storeId}::uuid AND status = 'pending' FOR UPDATE`;
    await tx.storeIdentityRequest.updateMany({
      where: { storeId, status: "pending" },
      data: {
        ...DOCUMENT_GONE,
        status: "approved",
        decidedAt: new Date(),
        decidedByOwnerId: ownerId,
      },
    });
    const { backToMarket } = await verifyStore(tx, storeId, WITHOUT_DOCUMENT, ownerId);
    await recordDecision(tx, store, ownerId, {
      decision: "approve",
      documentKind: WITHOUT_DOCUMENT,
      backToMarket,
    });
    return waiting.map((row) => row.object_key);
  });
  for (const objectKey of objectKeys) await removeDocument(objectKey);
  await tellMarketReady(); // ق-564
  return { storeId, status: "approved" };
}
