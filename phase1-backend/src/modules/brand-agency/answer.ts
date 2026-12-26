/**
 * ق-538 — the owner's side: the papers waiting, the badges in force, and the answer. An answer
 * deletes the photo (ق-289), is written in the platform's log, and goes to the merchant by mail
 * with its reason. Taking a badge back takes back every accepted paper of that brand.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForPlatformDesk, dbForStoreWrite } from "../../db/tenant-router.js";
import { signalOutboxWork } from "../../jobs/outbox-signal.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";
import { recordPlatformAuditEvent } from "../../services/platform-audit.service.js";
import { getStoreLogoBytes } from "../../services/product-image-storage.service.js";
import { removeDocument } from "../store-identity/document.js";
import { asDate, asDay, inForce } from "../../services/agency-badge.js";
import { refuseEnded } from "./papers.js";
import type { AgencyAnswer } from "./schema.js";

const LIST = "brand_agencies";
const STATUS = { approve: "approved", reject: "rejected", withdraw: "withdrawn" } as const;
const notFound = (): never => {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "الطلب غير موجود أو سبق الرد عليه.");
};

type Query = { filter: "pending" | "approved"; cursor?: string; limit?: number };

/** The waiting ones, or the badges in force; oldest first. */
export async function agencyQueue({ filter, ...asked }: Query) {
  const limit = parseListLimit(asked.limit);
  const cursor = await readListCursor(`${LIST}.${filter}`, asked.cursor);
  const rows = await dbForPlatformDesk().brandAgency.findMany({
    where: {
      ...(filter === "pending" ? { status: "pending" } : inForce()),
      ...keysetWhere("createdAt", "asc", cursor),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    select: {
      id: true,
      brandName: true,
      paperEndsOn: true,
      createdAt: true,
      brand: { select: { name: true } },
      store: {
        select: { name: true, slug: true, merchant: { select: { ownerName: true, phone: true } } },
      },
    },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(`${LIST}.${filter}`, last.createdAt, last.id)
  );
  const agencies = page.map(({ paperEndsOn, brand, ...row }) => ({
    ...row,
    endsOn: asDay(paperEndsOn),
    nameNow: brand.name,
  }));
  return { agencies, nextCursor };
}

export async function agencyPaper(agencyId: string) {
  const row = await dbForPlatformDesk().brandAgency.findUnique({
    where: { id: agencyId },
    select: { objectKey: true, contentType: true },
  });
  if (!row?.objectKey || !row.contentType) return notFound();
  return { contentType: row.contentType, bytes: await getStoreLogoBytes(row.objectKey) };
}

const ASKED = {
  id: true,
  storeId: true,
  brandId: true,
  brandName: true,
  paperEndsOn: true,
  objectKey: true,
  store: { select: { name: true, slug: true, merchant: { select: { email: true } } } },
} as const;
type Asked = Prisma.BrandAgencyGetPayload<{ select: typeof ASKED }>;

async function tellAndRecord(
  tx: Prisma.TransactionClient,
  row: Asked,
  ownerId: string,
  facts: { decision: AgencyAnswer["decision"]; note: string | null; endsOn: string }
) {
  const said = { brandName: row.brandName, ...facts };
  await tx.notificationOutbox.create({
    data: {
      storeId: row.storeId,
      eventType: "brand.agency_answered",
      recipientKind: "merchant",
      channel: "email",
      recipient: row.store.merchant.email,
      payload: {
        ...said,
        storeName: row.store.name,
        settingsPath: "/merchant/dashboard/products/brands",
      },
    },
  });
  await recordPlatformAuditEvent(tx, {
    entityType: "store",
    entityId: row.storeId,
    entityLabel: `${row.store.name} (${row.store.slug})`,
    action: "store_status_changed",
    actor: { kind: "platform_owner", id: ownerId },
    metadata: { scope: "brand_agency", ...said },
  });
}

export async function answerAgency(agencyId: string, input: AgencyAnswer, ownerId: string) {
  const { decision } = input;
  const from = decision === "withdraw" ? "approved" : "pending";
  const row = await dbForPlatformDesk().brandAgency.findFirst({
    where: { id: agencyId, status: from },
    select: ASKED,
  });
  if (!row) return notFound();
  const endsOn = (decision === "approve" && input.endsOn) || asDay(row.paperEndsOn);
  if (decision === "approve") refuseEnded(endsOn);
  const note = decision === "approve" ? null : (input.note ?? null);
  const its = decision === "withdraw" ? { brandId: row.brandId } : { id: row.id };
  const db = await dbForStoreWrite(row.storeId);
  await db.$transaction(async (tx) => {
    // the status in the WHERE: two answers at once cannot both be given
    const { count } = await tx.brandAgency.updateMany({
      where: { ...its, storeId: row.storeId, status: from },
      data: {
        status: STATUS[decision],
        ...{ objectKey: null, contentType: null, decisionNote: note },
        ...{ decidedAt: new Date(), decidedByOwnerId: ownerId },
        ...(decision === "approve" ? { paperEndsOn: asDate(endsOn) } : {}),
      },
    });
    if (!count) notFound();
    await tellAndRecord(tx, row, ownerId, { decision, note, endsOn });
  });
  await removeDocument(row.objectKey);
  signalOutboxWork();
  return { agencyId, status: STATUS[decision] };
}
