/**
 * Ideas study ج-10 — the store's own couriers (self-delivery): add, change and remove one. The
 * order keeps the courier's name as text (ق-246), so this list never rewrites a parcel already
 * handed over: it suggests the name at handover — those who cover the order's governorate
 * first — and adds the phone to the courier's line in the cash statement.
 */
import { Prisma } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { codReconciliation, listCourierNames } from "../../services/delivery.service.js";
import { toGovernorateKey } from "../../services/governorates.js";

/** A store's couriers are a short list chosen from at handover, never a growing table. */
const COURIER_LIMIT = 100;
const SELECT = { id: true, name: true, phone: true, governorates: true } as const;

type CourierInput = { name: string; phone: string | null; governorates: string[] };

function notFound(): never {
  throw new HttpError(404, "RESOURCE_NOT_FOUND", "المندوب غير موجود في هذا المتجر.");
}

function duplicateName(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    throw new HttpError(409, "STORE_COURIER_NAME_TAKEN", "يوجد مندوب بهذا الاسم في متجرك.");
  throw error;
}

export async function listStoreCouriers(storeId: string) {
  const db = await dbForStore(storeId);
  return db.storeCourier.findMany({
    where: { storeId },
    select: SELECT,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: COURIER_LIMIT,
  });
}

export async function createStoreCourier(storeId: string, input: CourierInput) {
  const db = await dbForStoreWrite(storeId);
  if ((await db.storeCourier.count({ where: { storeId } })) >= COURIER_LIMIT)
    throw new HttpError(
      409,
      "STORE_COURIER_LIMIT",
      `لمتجرك ${COURIER_LIMIT} مندوب، وهو الحدّ. احذف من لا يعمل معك أوّلاً.`
    );
  return db.storeCourier
    .create({ data: { storeId, ...input }, select: SELECT })
    .catch(duplicateName);
}

export async function updateStoreCourier(storeId: string, courierId: string, input: CourierInput) {
  const db = await dbForStoreWrite(storeId);
  const changed = await db.storeCourier
    .updateMany({ where: { id: courierId, storeId }, data: input })
    .catch(duplicateName);
  if (!changed.count) notFound();
  return { id: courierId, ...input };
}

export async function deleteStoreCourier(storeId: string, courierId: string) {
  const db = await dbForStoreWrite(storeId);
  const gone = await db.storeCourier.deleteMany({ where: { id: courierId, storeId } });
  if (!gone.count) notFound();
}

/**
 * The names offered at handover: the store's couriers first — those who cover `governorate` (or
 * cover anywhere) ahead of the rest — then the names recently typed by hand, without repeats.
 */
async function courierSuggestions(storeId: string, recent: string[], governorate: string | null) {
  const roster = await listStoreCouriers(storeId);
  const covers = (row: { governorates: string[] }) =>
    !governorate || !row.governorates.length || row.governorates.includes(governorate);
  const ordered = [...roster.filter(covers), ...roster.filter((row) => !covers(row))];
  const names = ordered.map((row) => row.name);
  const known = new Set(names.map((name) => name.trim().toLowerCase()));
  return [...names, ...recent.filter((name) => !known.has(name.trim().toLowerCase()))];
}

/** The phone beside each courier's name in the statement — matched like the unique index. */
async function courierPhones(storeId: string) {
  const roster = await listStoreCouriers(storeId);
  return new Map(roster.map((row) => [row.name.trim().toLowerCase(), row.phone]));
}

/**
 * ع-5 — the governorate's default courier: the one courier on the list who names it, else the
 * one who covers anywhere; null when none or several do, or the governorate is unknown.
 */
function defaultCourier(roster: { name: string; governorates: string[] }[], key: string | null) {
  if (!key) return null;
  const named = roster.filter((row) => row.governorates.includes(key));
  const pool = named.length ? named : roster.filter((row) => !row.governorates.length);
  return pool.length === 1 ? pool[0].name : null;
}

/**
 * GET orders/couriers (ق-246's suggestions), now led by the store's couriers. `?governorate=`
 * (the order's) puts those who cover it first, and names its default courier (ع-5), which the
 * handover field starts with; an unknown governorate is ignored, never refused.
 */
export async function handoverCourierNames(storeId: string, query: Record<string, unknown>) {
  const key = toGovernorateKey(query.governorate);
  const [couriers, roster] = await Promise.all([
    courierSuggestions(storeId, await listCourierNames(storeId), key),
    listStoreCouriers(storeId),
  ]);
  return { couriers, suggested: defaultCourier(roster, key) };
}

/** The cash statement (ق-246) with each courier's phone from the store's list, or null. */
export async function reconciliationWithPhones(storeId: string, query: Record<string, unknown>) {
  const [report, phones] = await Promise.all([
    codReconciliation(storeId, query),
    courierPhones(storeId),
  ]);
  const phoneOf = (name: string) => phones.get(name.trim().toLowerCase()) ?? null;
  return {
    ...report,
    couriers: report.couriers.map((row) => ({ ...row, phone: phoneOf(row.courierName) })),
  };
}
