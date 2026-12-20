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
 * One domain per store, behind the plan's «custom_domain» switch (ل-13).
 */
import { randomBytes } from "node:crypto";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForPlatformDesk, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { assertPlanSwitch } from "../../services/entitlement/switches.js";
import { createHostname, deleteHostname, isLive, readHostname, saasConfig } from "./cloudflare.js";
import { dnsRecords, readDns } from "./dns.js";
import { cleanHostname, domainTarget } from "./hostname.js";
import { logger } from "../../logging/logger.js";

const DNS_WAIT_MS = 7 * 24 * 60 * 60 * 1000;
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
} as const;

type Row = { id: string; storeId: string; hostname: string; token: string; status: string };
type Db = Awaited<ReturnType<typeof dbForStoreWrite>>;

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
    throw new HttpError(503, "DOMAINS_NOT_CONFIGURED", "ربط النطاقات غير مفعّل على المنصّة بعد.");
  const cleaned = cleanHostname(raw);
  if ("problem" in cleaned) throw new HttpError(422, "DOMAIN_INVALID", cleaned.problem);
  const db = await dbForStoreWrite(store.id);
  if (await db.storeDomain.findUnique({ where: { storeId: store.id }, select: { id: true } }))
    throw new HttpError(409, "DOMAIN_EXISTS", "لمتجرك نطاق — احذفه أوّلاً لتضع غيره.");
  // A name is one store's across the whole platform, so this one question looks past the store.
  const everywhere = dbForPlatformDesk();
  const taken =
    (await everywhere.storeDomain.count({ where: { hostname: cleaned.hostname } })) +
    (await everywhere.store.count({ where: { customDomain: cleaned.hostname } }));
  if (taken > 0) throw new HttpError(409, "DOMAIN_TAKEN", "هذا النطاق مربوط بمتجر آخر.");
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

async function setProblem(db: Db, id: string, problem: string | null, now: Date) {
  await db.storeDomain.update({
    where: { id },
    data: { lastProblem: problem, lastCheckedAt: now },
  });
}

async function proveDns(db: Db, row: Row, target: string, now: Date) {
  const { proved, pointed } = await readDns(row.hostname, row.token, target);
  if (!proved || !pointed) {
    const missing = !proved ? "لم نجد سجلّ TXT بالقيمة الصحيحة" : `لم نجد CNAME يشير إلى ${target}`;
    await setProblem(db, row.id, `${missing} — قد يتأخّر ظهور السجلّات حتى ساعات.`, now);
    return false;
  }
  const made = await createHostname(row.hostname);
  await db.storeDomain.update({
    where: { id: row.id },
    data: { status: "pending_tls", verifiedAt: now, cfHostnameId: made?.id ?? null },
  });
  return true;
}

async function awaitCertificate(db: Db, row: Row & { cfHostnameId: string | null }, now: Date) {
  const hostname = row.cfHostnameId ? await readHostname(row.cfHostnameId) : null;
  if (!isLive(hostname)) {
    await setProblem(db, row.id, "ننتظر إصدار شهادة الأمان — عادةً دقائق.", now);
    return;
  }
  await db.$transaction([
    db.storeDomain.update({
      where: { id: row.id },
      data: { status: "active", activatedAt: now, lastProblem: null, lastCheckedAt: now },
    }),
    db.store.update({ where: { id: row.storeId }, data: { customDomain: row.hostname } }),
  ]);
}

/** One step forward if the world allows it; never backwards. */
async function advance(storeId: string, now: Date) {
  const target = configured();
  const db = await dbForStoreWrite(storeId);
  const row = await db.storeDomain.findUnique({ where: { storeId } });
  if (!row || !target || row.status === "active" || row.status === "failed") return;
  try {
    if (row.status === "pending_dns") {
      if (now.getTime() - row.createdAt.getTime() > DNS_WAIT_MS) {
        await db.storeDomain.update({
          where: { id: row.id },
          data: {
            status: "failed",
            lastProblem: "مرّ أسبوع بلا السجلّات — احذف النطاق وابدأ من جديد.",
          },
        });
        return;
      }
      if (!(await proveDns(db, row, target, now))) return;
    }
    const fresh = await db.storeDomain.findUniqueOrThrow({ where: { id: row.id } });
    await awaitCertificate(db, fresh, now);
  } catch (error) {
    await setProblem(db, row.id, `تعذّر الإكمال الآن: ${(error as Error).message}`, now);
  }
}

export async function checkDomain(store: { id: string; slug: string }, now = new Date()) {
  await advance(store.id, now);
  return domainOverview(store);
}

export async function removeDomain(store: { id: string; slug: string }) {
  const db = await dbForStoreWrite(store.id);
  const row = await db.storeDomain.findUnique({ where: { storeId: store.id } });
  if (!row) throw new HttpError(404, "DOMAIN_NOT_FOUND", "لا نطاق مربوطاً بمتجرك.");
  // ق-347: kept when Cloudflare cannot delete its hostname — forgotten here, the name would stay
  // in the zone and could not be connected again, by this store or any other.
  if (row.cfHostnameId)
    await deleteHostname(row.cfHostnameId).catch((error: Error) => {
      logger.warn("domain.remove_failed", { storeId: store.id, reason: error.message });
      throw new HttpError(
        502,
        "DOMAIN_PROVIDER_UNAVAILABLE",
        "تعذّر فكّ النطاق لدى مزوّد الشهادات الآن — بقي النطاق مربوطاً. جرّب بعد قليل."
      );
    });
  await db.$transaction([
    db.store.updateMany({
      where: { id: store.id, customDomain: row.hostname },
      data: { customDomain: null },
    }),
    db.storeDomain.delete({ where: { id: row.id } }),
  ]);
  return domainOverview(store);
}

/** The worker's tick: every domain still waiting, least recently checked first. */
export async function domainSweepJob(now = new Date()) {
  if (!configured()) return { checked: 0 };
  const waiting = await dbForPlatformDesk().storeDomain.findMany({
    where: { status: { in: ["pending_dns", "pending_tls"] } },
    select: { storeId: true },
    orderBy: { lastCheckedAt: { sort: "asc", nulls: "first" } },
    take: 100,
  });
  for (const { storeId } of waiting) await advance(storeId, now);
  return { checked: waiting.length };
}
