/**
 * Ideas study ل-6 (ق-289) — the owner's lists: the requests waiting for him (oldest first), the
 * stores not verified yet (with how long each has left in the market), and the verified ones.
 */
import { prisma } from "../../db/prisma.js";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "../../services/list-page.js";

type Query = { filter: "pending" | "unverified" | "verified"; cursor?: string; limit?: number };

async function pendingRequests(query: Query) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor("identity_requests", query.cursor);
  const rows = await dbForPlatformDesk().storeIdentityRequest.findMany({
    where: { status: "pending", ...keysetWhere("createdAt", "asc", cursor) },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    select: {
      id: true,
      documentKind: true,
      documentNumber: true,
      createdAt: true,
      store: {
        select: {
          name: true,
          slug: true,
          marketStatus: true,
          identityDueAt: true,
          merchant: { select: { ownerName: true, phone: true } },
        },
      },
    },
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor("identity_requests", last.createdAt, last.id)
  );
  return { requests: page, nextCursor };
}

const STORE_SELECT = {
  id: true,
  name: true,
  slug: true,
  createdAt: true,
  marketStatus: true,
  identityDueAt: true,
  marketHiddenUnverified: true,
  identityVerifiedAt: true,
  identityDocumentKind: true,
  identityVerifiedByOwner: { select: { displayName: true } },
} as const;

async function unverifiedStores(query: Query) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor("identity_unverified", query.cursor);
  const rows = await prisma.store.findMany({
    where: { identityVerifiedAt: null, ...keysetWhere("createdAt", "desc", cursor) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: STORE_SELECT,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor("identity_unverified", last.createdAt, last.id)
  );
  return { stores: page, nextCursor };
}

async function verifiedStores(query: Query) {
  const limit = parseListLimit(query.limit);
  const cursor = await readListCursor("identity_verified", query.cursor);
  const rows = await prisma.store.findMany({
    where: {
      identityVerifiedAt: { not: null },
      ...keysetWhere("identityVerifiedAt", "desc", cursor),
    },
    orderBy: [{ identityVerifiedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    select: STORE_SELECT,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor("identity_verified", last.identityVerifiedAt!, last.id)
  );
  return { stores: page, nextCursor };
}

export function identityQueue(query: Query) {
  if (query.filter === "pending") return pendingRequests(query);
  return query.filter === "verified" ? verifiedStores(query) : unverifiedStores(query);
}
