/**
 * codiq menus pass A — store-scoped customer directory.
 * Serves the merchant AND staff «العملاء» pages through one guard-protected
 * read (requireStoreActor with "customers.view" at the route). new = registered
 * within the last 30 days; the activity segments are customer-activity.ts (ت-2).
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import type { StoreActor } from "../auth/staff-permissions.js";
import { A_CUSTOMER, recordAuditEvent } from "./soft-delete/audit-log.service.js";
import { prisma } from "../db/prisma.js";
import {
  encodeListCursor,
  keysetWhere,
  pageOf,
  parseListLimit,
  readListCursor,
} from "./list-page.js";
import { phoneNeedle } from "./merchant-search.service.js";
import {
  activityOf,
  activityWhere,
  lastPurchaseSelect,
  purchaseStats,
  NO_PURCHASE,
} from "./customer-activity.js";
import { mergeSearchPages, searchEngine } from "./search/index.js";
import { birthDateText } from "./storefront/birth-date.js";

const SEGMENTS = ["new", "active", "at_risk", "inactive", "prospect"] as const;
type CustomerSegment = (typeof SEGMENTS)[number];

type CustomerDirectoryRow = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  createdAt: Date;
  /** ق-316: the birthday he gave, `YYYY-MM-DD`; null when he gave none. */
  birthDate: string | null;
  ordersCount: number;
  lastOrderAt: Date | null;
  firstOrderAt: Date | null;
  averageOrderIqd: number | null;
  activity: ReturnType<typeof activityOf>;
  groups: { id: string; name: string }[];
};

function parseSegment(value: unknown): CustomerSegment | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || !SEGMENTS.includes(value as CustomerSegment)) {
    throw new HttpError(
      422,
      "INVALID_CUSTOMER_SEGMENT",
      "segment يجب أن يكون new أو active أو at_risk أو inactive أو prospect."
    );
  }
  return value as CustomerSegment;
}

/**
 * PG-6 (ق-74): how many ranked matches a `q` narrows the directory to before
 * the page's own keyset takes over. Same reasoning, same number, as the order
 * list — the engine may not mint a cursor, so `q` is an `id IN (…)` narrowing
 * and the existing `createdAt DESC, id DESC` cursor pages through it unchanged.
 */
const SEARCH_ID_CAP = 200;

/**
 * PG-6 fixes three things about this search at once.
 *
 *  1. The three-column `OR` is split into three single-column statements. The
 *     planner refuses a BitmapOr across different columns and falls straight
 *     back to a sequential scan — measured in this repo at 39.4 ms versus
 *     1.0 ms for the split query (migration 20260827190000, header lines 33-40).
 *  2. It searches `phone_normalized`, NOT the raw `phone`. The palette always
 *     searched the normalized column, so the palette's own `?q=<phone>` deep
 *     link used to land on a directory page that found nothing.
 *  3. It carries `phoneNeedle`'s 4-digit, phone-shaped gate, which this file
 *     never had: `phone: { contains: q }` on ANY string is exactly the bug the
 *     gate was written for — `AB-0001` surfacing the customer whose number
 *     merely contains `0001` (owner decision 2, on every surface).
 */
async function customerSearch(storeId: string, q: string) {
  const phone = phoneNeedle(q);
  const base = { storeId, needle: q, limit: SEARCH_ID_CAP };
  const pages = await Promise.all([
    searchEngine.search("customers.fullName", base),
    searchEngine.search("customers.email", base),
    ...(phone ? [searchEngine.search("customers.phone", { ...base, needle: phone })] : []),
  ]);
  const { hits, hasMore } = mergeSearchPages(pages, SEARCH_ID_CAP);
  return { ids: hits.map((hit) => hit.id), capped: hasMore };
}

/** The cursor's list kind. One per list, so a cursor cannot cross lists. */
const LIST_KIND = "merchant.customers";

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** ت-2: `group` narrows the directory to one of the store's customer groups. */
function parseGroup(value: unknown): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || !UUID_SHAPE.test(value))
    throw new HttpError(422, "INVALID_CUSTOMER_GROUP", "المجموعة المطلوبة غير صالحة.");
  return value;
}

/** The segment, search and group (ت-2) that narrow the directory — everything but the page. */
async function directoryFilter(storeId: string, query: Record<string, unknown>) {
  const segment = parseSegment(query.segment);
  const groupId = parseGroup(query.group);
  const q = typeof query.q === "string" && query.q.trim() ? query.q.trim() : undefined;
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const found = q ? await customerSearch(storeId, q) : undefined;
  const where = {
    storeId,
    erasedAt: null, // ق-420: his orders stay in the order list, under «زبون محذوف»
    ...(segment === "new" ? { createdAt: { gte: thirtyDaysAgo } } : {}),
    ...(segment && segment !== "new" ? activityWhere(segment) : {}),
    ...(found ? { id: { in: found.ids } } : {}),
    ...(groupId ? { groupMemberships: { some: { groupId, storeId } } } : {}),
  };
  return { where, searchCapped: found?.capped ?? false };
}

/**
 * One directory row. ق-201: `isGuest` lets the directory say «ضيف» — a shopper who bought
 * without choosing a password, and whom the merchant cannot expect to sign in.
 */
const DIRECTORY_ROW = {
  id: true,
  fullName: true,
  phone: true,
  email: true,
  isActive: true,
  isGuest: true,
  birthDate: true, // ق-316
  createdAt: true,
  _count: { select: { orders: true } },
  ...lastPurchaseSelect,
  groupMemberships: {
    select: { group: { select: { id: true, name: true } } },
    orderBy: { group: { name: "asc" as const } },
  },
} satisfies Prisma.CustomerSelect;

type CustomerPage = {
  customers: CustomerDirectoryRow[];
  nextCursor: string | null;
  searchCapped: boolean;
};

export async function listStoreCustomers(
  storeId: string,
  query: Record<string, unknown>
): Promise<CustomerPage> {
  const limit = parseListLimit(query.limit);
  // 20-2: the cursor is opaque and carries its own `(createdAt, id)`, so the
  // page is a KEYSET predicate and Prisma never resolves an anchor row by id
  // alone. `legacy:` is the one-time ramp for a bare uuid this route minted
  // before this branch — resolved store-scoped, exactly as it always was.
  const cursor = await readListCursor(LIST_KIND, query.cursor, {
    legacy: async (id) => {
      const row = await prisma.customer.findFirst({
        where: { id, storeId },
        select: { createdAt: true },
      });
      return row ? { value: row.createdAt } : null;
    },
  });
  const { where, searchCapped } = await directoryFilter(storeId, query);
  const rows = await prisma.customer.findMany({
    where: { ...where, ...keysetWhere("createdAt", "desc", cursor) },
    select: DIRECTORY_ROW,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const { page, nextCursor } = pageOf(rows, limit, (last) =>
    encodeListCursor(LIST_KIND, last.createdAt, last.id)
  );
  const stats = await purchaseStats(storeId, page);
  return {
    customers: page.map((row) => {
      const lastOrderAt = row.orders[0]?.createdAt ?? null;
      return {
        ...(stats.get(row.id) ?? NO_PURCHASE),
        ...{ id: row.id, fullName: row.fullName, phone: row.phone, email: row.email },
        ...{ isActive: row.isActive, createdAt: row.createdAt, ordersCount: row._count.orders },
        ...{
          lastOrderAt,
          activity: activityOf(lastOrderAt),
          birthDate: birthDateText(row.birthDate),
        },
        groups: row.groupMemberships.map((membership) => membership.group),
      };
    }),
    nextCursor,
    searchCapped,
  };
}

/**
 * ق-179 — the switch behind `Customer.isActive`.
 *
 * The column has been enforced at the door since phase 9 — a blocked shopper
 * cannot sign in, and an open session is refused on its next request — and
 * nothing in the platform could set it. The cash-on-delivery loss this exists
 * for is the shopper who orders and does not open the door; the merchant
 * needed the switch, not a new wall.
 *
 * It is POLICY, so it is an audit event with the reason on it, and it rides
 * `settings.manage` rather than the day-to-day `customers.view`. The shopper
 * is told nothing beyond what a wrong password would tell him (19-د).
 */
export async function setCustomerActive(
  storeId: string,
  customerId: string,
  actor: StoreActor,
  input: { isActive: boolean; reason?: string }
): Promise<{ id: string; isActive: boolean }> {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findFirst({
      where: { id: customerId, storeId, erasedAt: null },
      select: { id: true, isActive: true },
    });
    if (!customer)
      throw new HttpError(404, "RESOURCE_NOT_FOUND", "الزبون غير موجود في هذا المتجر.");
    if (customer.isActive !== input.isActive) {
      await tx.customer.update({ where: { id: customer.id }, data: { isActive: input.isActive } });
      await recordAuditEvent(tx, {
        storeId,
        entityType: "customer",
        entityId: customer.id,
        entityLabel: A_CUSTOMER,
        action: input.isActive ? "customer.unblocked" : "customer.blocked",
        actor,
        metadata: input.reason ? { reason: input.reason } : undefined,
      });
    }
    return { id: customer.id, isActive: input.isActive };
  });
}
