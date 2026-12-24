/**
 * ق-334 (24-ب) — a merchant's own domain, connected without the platform owner lifting a finger.
 *
 *   pending_dns  → he adds two records (TXT proof, CNAME to the platform); «تحقّق الآن» or the
 *                  worker's next tick reads them;
 *   pending_tls  → both found: Cloudflare for SaaS is asked for the hostname and issues the
 *                  certificate over HTTP by itself;
 *   active       → hostname and certificate active: only NOW does stores.custom_domain change,
 *                  so the store answers on a name that already has a certificate;
 *   failed       → seven days without the records; he removes it and starts again.
 *
 * One domain per store, behind the plan's «custom_domain» switch (ل-13). Who holds a name, and how
 * long he keeps it, is hold.ts (ق-419).
 */
import { randomBytes } from "node:crypto";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForPlatformDesk, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { deleteHostname, ensureHostname, isLive, readHostname, saasConfig } from "./cloudflare.js";
import { dnsRecords, readPointer, readProof } from "./dns.js";
import { checkHeld, claim, note, RECORDS_WAIT_MS, type Db, type Row } from "./hold.js";
import { cleanHostname, domainTarget } from "./hostname.js";
import { forgetAddress } from "../../services/store-host.service.js";
import { logger } from "../../logging/logger.js";

/** A live name is read again this often; a waiting one at every tick. */
const LIVE_CHECK_MS = 6 * 60 * 60 * 1000;
/** What the merchant reads when a check could not be made; why is in the server's log. */
const COULD_NOT_CHECK = "تعذّر إكمال الفحص الآن. نعيده وحدنا بعد قليل.";
const WAITING_FOR_TLS = "ننتظر إصدار شهادة الأمان — عادةً دقائق.";
const VIEW = {
  id: true,
  hostname: true,
  token: true,
  status: true,
  lastProblem: true,
  lastCheckedAt: true,
  createdAt: true,
  verifiedAt: true,
  activatedAt: true,
  failingSince: true,
} as const;

function configured() {
  const target = domainTarget();
  return target && saasConfig() ? target : null;
}

export async function domainOverview(store: { id: string; slug: string }) {
  const db = await dbForStore(store.id);
  const domain = await db.storeDomain.findUnique({ where: { storeId: store.id }, select: VIEW });
  const target = configured();
  return {
    storeSlug: store.slug,
    configured: target !== null,
    domain,
    records: domain && target ? dnsRecords(domain.hostname, domain.token, target) : [],
  };
}

export async function connectDomain(
  store: { id: string; slug: string; merchantId: string },
  createdBy: string,
  raw: string
) {
  await assertPlanSwitch(store.merchantId, "custom_domain");
  if (!configured())
    throw new HttpError(503, "DOMAINS_NOT_CONFIGURED", "ربط الدومينات غير مفعّل على المنصّة بعد.");
  const cleaned = cleanHostname(raw);
  if ("problem" in cleaned) throw new HttpError(422, "DOMAIN_INVALID", cleaned.problem);
  const db = await dbForStoreWrite(store.id);
  if (await db.storeDomain.findUnique({ where: { storeId: store.id }, select: { id: true } }))
    throw new HttpError(409, "DOMAIN_EXISTS", "لمتجرك دومين — احذفه أوّلاً لتضع غيره.");
  await db.storeDomain.create({
    data: {
      storeId: store.id,
      hostname: cleaned.hostname,
      token: `codiq-verify=${randomBytes(18).toString("base64url")}`,
      createdBy,
    },
  });
  return domainOverview(store);
}

async function proveDns(db: Db, row: Row, target: string, now: Date) {
  const [proof, pointer] = await Promise.all([
    readProof(row.hostname, row.token),
    readPointer(row.hostname, target),
  ]);
  if (proof === "found" && pointer === "found") return claim(db, row, now);
  const missing =
    proof !== "found"
      ? "لم نجد السجلّ الثاني (TXT) بالقيمة الصحيحة"
      : `لم نجد السجلّ الأوّل (CNAME) يشير إلى ${target}`;
  await note(db, row.id, `${missing} — قد يتأخّر ظهور السجلّات حتى ساعات.`, now);
  return false;
}

async function awaitCertificate(db: Db, id: string, now: Date) {
  const row = await db.storeDomain.findUniqueOrThrow({ where: { id } });
  if (!row.cfHostnameId) {
    const made = await ensureHostname(row.hostname);
    if (made)
      await db.storeDomain.update({ where: { id: row.id }, data: { cfHostnameId: made.id } });
    return note(db, row.id, WAITING_FOR_TLS, now);
  }
  if (!isLive(await readHostname(row.cfHostnameId))) return note(db, row.id, WAITING_FOR_TLS, now);
  await db.$transaction([
    db.storeDomain.update({
      where: { id: row.id },
      data: { status: "active", activatedAt: now, lastProblem: null, lastCheckedAt: now },
    }),
    db.store.update({ where: { id: row.storeId }, data: { customDomain: row.hostname } }),
  ]);
  forgetAddress(row.hostname);
}

/** One look at a store's domain: forward if the world allows it, back only as hold.ts says. */
async function advance(storeId: string, now: Date) {
  const target = configured();
  const db = await dbForStoreWrite(storeId);
  const row = await db.storeDomain.findUnique({ where: { storeId } });
  if (!row || !target || row.status === "failed") return;
  try {
    if (row.status === "pending_dns") {
      if (now.getTime() - row.createdAt.getTime() > RECORDS_WAIT_MS) {
        await db.storeDomain.update({
          where: { id: row.id },
          data: {
            status: "failed",
            lastProblem: "مرّ أسبوع بلا السجلّات — احذف الدومين وابدأ من جديد.",
          },
        });
        return;
      }
      if (!(await proveDns(db, row, target, now))) return;
    } else if (!(await checkHeld(db, row, target, now)) || row.status === "active") return;
    await awaitCertificate(db, row.id, now);
  } catch (error) {
    const reason = (error as Error).message;
    logger.warn("domain.check_failed", { storeId, reason });
    await note(db, row.id, COULD_NOT_CHECK, now);
  }
}

export async function checkDomain(store: { id: string; slug: string }, now = new Date()) {
  await advance(store.id, now);
  return domainOverview(store);
}

export async function removeDomain(store: { id: string; slug: string }) {
  const db = await dbForStoreWrite(store.id);
  const row = await db.storeDomain.findUnique({ where: { storeId: store.id } });
  if (!row) throw new HttpError(404, "DOMAIN_NOT_FOUND", "لا دومين مربوطاً بمتجرك.");
  // ق-347: kept when Cloudflare cannot delete its hostname — forgotten here, the name would stay
  // in the zone and could not be connected again, by this store or any other.
  if (row.cfHostnameId)
    await deleteHostname(row.cfHostnameId).catch((error: Error) => {
      logger.warn("domain.remove_failed", { storeId: store.id, reason: error.message });
      throw new HttpError(
        502,
        "DOMAIN_PROVIDER_UNAVAILABLE",
        "تعذّر فكّ الدومين لدى مزوّد الشهادات الآن — بقي الدومين مربوطاً. جرّب بعد قليل."
      );
    });
  await db.$transaction([
    db.store.updateMany({
      where: { id: store.id, customDomain: row.hostname },
      data: { customDomain: null },
    }),
    db.storeDomain.delete({ where: { id: row.id } }),
  ]);
  forgetAddress(row.hostname);
  return domainOverview(store);
}

/** The worker's tick: every domain still waiting, and the live ones due, longest unread first. */
export async function domainSweepJob(now = new Date()) {
  if (!configured()) return { checked: 0 };
  const due = new Date(now.getTime() - LIVE_CHECK_MS);
  const rows = await dbForPlatformDesk().storeDomain.findMany({
    where: {
      OR: [
        { status: { in: ["pending_dns", "pending_tls"] } },
        { status: "active", lastCheckedAt: { lt: due } },
      ],
    },
    select: { storeId: true },
    orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } },
    take: 100,
  });
  for (const { storeId } of rows) await advance(storeId, now);
  return { checked: rows.length };
}
