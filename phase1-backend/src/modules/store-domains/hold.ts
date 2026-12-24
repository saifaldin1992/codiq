/**
 * ق-419 — who holds a name. Any store may ask for one; the store whose TXT record is in the name's
 * own DNS holds it, and keeps it while its two records stay.
 *
 *   claim        the proof is in place → the name becomes this store's. One that another store
 *                holds moves only when that store's own proof has left the DNS;
 *   checkHeld    a held name, read again: a missing record starts the week, its return ends it;
 *   release      the week passed, or the name changed hands → the store stops answering on it.
 */
import { Prisma } from "@prisma/client";
import { dbForPlatformDesk, dbForStoreWrite } from "../../db/tenant-router.js";
import { signalOutboxWork } from "../../jobs/outbox-signal.js";
import { forgetAddress } from "../../services/store-host.service.js";
import { deleteHostname, isLive, readHostname } from "./cloudflare.js";
import { dnsRecords, readPointer, readProof } from "./dns.js";

export const RECORDS_WAIT_MS = 7 * 24 * 60 * 60 * 1000;
const HELD = ["pending_tls", "active"];

export type Db = Awaited<ReturnType<typeof dbForStoreWrite>>;
export type Row = Prisma.StoreDomainGetPayload<object>;
type Why = "records" | "moved";

export async function note(db: Db, id: string, lastProblem: string | null, now: Date) {
  await db.storeDomain.update({ where: { id }, data: { lastProblem, lastCheckedAt: now } });
}

async function mailMerchant(
  db: Db | Prisma.TransactionClient,
  row: Row,
  eventType: "store.domain_failing" | "store.domain_released",
  facts: Prisma.InputJsonObject
) {
  const store = await db.store.findUniqueOrThrow({
    where: { id: row.storeId },
    select: { name: true, slug: true, merchant: { select: { email: true } } },
  });
  await db.notificationOutbox.create({
    data: {
      storeId: row.storeId,
      eventType,
      recipientKind: "merchant",
      channel: "email",
      recipient: store.merchant.email,
      payload: {
        storeName: store.name,
        hostname: row.hostname,
        settingsPath: "/merchant/dashboard/settings/domain",
        storePath: `/store/${store.slug}`,
        ...facts,
      },
    },
  });
}

/** Cloudflare first: a name it still serves stays held here, and the next check tries again. */
async function release(row: Row, why: Why, now: Date) {
  if (row.cfHostnameId) await deleteHostname(row.cfHostnameId);
  const db = await dbForStoreWrite(row.storeId);
  await db.$transaction(async (tx) => {
    const letGo = await tx.storeDomain.updateMany({
      where: { id: row.id, status: { in: HELD } },
      data: {
        status: "failed",
        cfHostnameId: null,
        failingSince: null,
        lastCheckedAt: now,
        lastProblem:
          why === "moved"
            ? "أثبت متجر آخر أن الدومين له، فانفصل عن متجرك."
            : "غاب أحد السجلّين أسبوعاً، فانفصل الدومين عن متجرك — احذفه وابدأ من جديد.",
      },
    });
    if (letGo.count === 0) return;
    await tx.store.updateMany({
      where: { id: row.storeId, customDomain: row.hostname },
      data: { customDomain: null },
    });
    if (row.status === "active") await mailMerchant(tx, row, "store.domain_released", { why });
  });
  forgetAddress(row.hostname);
  signalOutboxWork();
}

/** True when nobody else holds the name now — a holder without his proof lets it go here. */
async function isFree(row: Row, now: Date) {
  const everywhere = dbForPlatformDesk();
  const others = { hostname: row.hostname, storeId: { not: row.storeId } };
  const holder = await everywhere.storeDomain.findFirst({
    where: { ...others, status: { in: HELD } },
  });
  if (holder) {
    if ((await readProof(holder.hostname, holder.token)) !== "missing") return false;
    await release(holder, "moved", now);
  }
  const elsewhere = { customDomain: row.hostname, id: { not: row.storeId } };
  return (await everywhere.store.count({ where: elsewhere })) === 0;
}

export async function claim(db: Db, row: Row, now: Date) {
  const free = await isFree(row, now);
  if (free)
    try {
      await db.storeDomain.update({
        where: { id: row.id },
        data: { status: "pending_tls", verifiedAt: now, lastCheckedAt: now },
      });
      return true;
    } catch (error) {
      // Two stores proved it at one moment: the first holds it (store_domains_proven_key).
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"))
        throw error;
    }
  await note(db, row.id, "الدومين يعمل على متجر آخر في المنصّة. افصله من هناك أوّلاً.", now);
  return false;
}

async function missingRecord(row: Row, target: string) {
  const [proof, pointer] = await Promise.all([
    readProof(row.hostname, row.token),
    readPointer(row.hostname, target),
  ]);
  if (proof === "missing") return "TXT" as const;
  if (pointer !== "missing") return proof === "unknown" || pointer === "unknown" ? undefined : null;
  // Behind the merchant's own Cloudflare proxy the CNAME is not visible; the edge says it is live.
  const edge = row.cfHostnameId ? await readHostname(row.cfHostnameId) : null;
  return isLive(edge) ? null : ("CNAME" as const);
}

/** Reads a held name's records again. True: it is still this store's. */
export async function checkHeld(db: Db, row: Row, target: string, now: Date) {
  const missing = await missingRecord(row, target);
  if (missing === undefined) {
    await db.storeDomain.update({ where: { id: row.id }, data: { lastCheckedAt: now } });
    return true;
  }
  if (missing === null) {
    await db.storeDomain.update({
      where: { id: row.id },
      data: { failingSince: null, lastProblem: null, lastCheckedAt: now },
    });
    return true;
  }
  const since = row.failingSince ?? now;
  if (now.getTime() - since.getTime() >= RECORDS_WAIT_MS) {
    await release(row, "records", now);
    return false;
  }
  await db.storeDomain.update({
    where: { id: row.id },
    data: {
      failingSince: since,
      lastProblem: `لم نجد سجلّ ${missing} — أعده كما في الجدول قبل مرور أسبوع.`,
      lastCheckedAt: now,
    },
  });
  if (!row.failingSince && row.status === "active") {
    const record = dnsRecords(row.hostname, row.token, target).find((one) => one.type === missing)!;
    const until = new Date(since.getTime() + RECORDS_WAIT_MS).toISOString();
    await mailMerchant(db, row, "store.domain_failing", { record, until });
    signalOutboxWork();
  }
  return true;
}
