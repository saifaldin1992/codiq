/**
 * ق-554 — fills the staging site: five merchants unlike each other, with their products, customers
 * and orders, on the ordinary site — not the demo mode of `seed-demo.ts`, which closes the owner's
 * panel and holds back what the owner has to try. Nothing is ever emptied: a store that is already
 * there stays as it was left, so a second run adds nothing, and what was tried by hand survives.
 * The passwords alone are set again on each run, from the settings.
 *
 * Refused before any write unless the settings name this very database and the site is staging
 * (seed/staging-gate.ts).
 *
 * Run: pnpm staging:seed — or, on GitHub, Actions → staging data → Run workflow.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPasswordHash } from "../src/auth/identity.js";
import { prisma } from "../src/db/prisma.js";
import { recomputeMarketMetrics } from "../src/modules/market-stores/metrics.service.js";
import { createFirstOwner } from "./create-first-owner.js";
import { drawPictures } from "./seed/pictures.js";
import { stagingSettings, type StagingSettings } from "./seed/staging-gate.js";
import { mailOf, STAGING_STORES } from "./seed/staging-stores.js";
import { openStagingStore } from "./seed/staging-store.js";

/** The owner's account, only on a site that has none. */
async function seatOwner(owner: StagingSettings["owner"]): Promise<string> {
  if ((await prisma.platformOwner.count()) > 0) return "موجود من قبل، ولم يُلمس";
  if (!owner) return "غير موجود: أنشئه بالأمر pnpm owner:create";
  await createFirstOwner({ ...owner, displayName: "مالك المنصّة" });
  return "أُنشئ بالبريد المكتوب في الإعدادات";
}

/** The passwords as the settings say today, for these stores' people alone. */
async function setPasswords(passwordHash: string) {
  const slugs = STAGING_STORES.map((store) => store.slug);
  const merchants = slugs.map((slug) => mailOf(slug));
  const staff = slugs.map((slug) => mailOf(`${slug}-staff`));
  const phones = STAGING_STORES.flatMap((store) => store.customers.map((one) => one.phone));
  const data = { passwordHash };
  await prisma.merchant.updateMany({ where: { email: { in: merchants } }, data });
  await prisma.staff.updateMany({ where: { email: { in: staff } }, data });
  await prisma.customer.updateMany({
    where: { store: { slug: { in: slugs } }, phoneNormalized: { in: phones }, isGuest: false },
    data,
  });
}

/** The market is shown on staging without waiting for its ninth store (ق-545). */
async function openMarket() {
  const opened = { key: "market.opened_at", value: new Date().toISOString() };
  await prisma.platformSetting.createMany({ data: [opened], skipDuplicates: true });
}

export async function seedStaging(settings: StagingSettings) {
  const passwordHash = await createPasswordHash(settings.password);
  const pictures = Boolean(process.env.PRODUCT_S3_BUCKET);
  const report: { slug: string; phone: string; made: boolean; drawn: number }[] = [];
  const ids: string[] = [];
  for (const seed of STAGING_STORES) {
    const { slug, phone } = seed;
    const there = await prisma.store.findUnique({ where: { slug }, select: { id: true } });
    const id = there?.id ?? (await openStagingStore(seed, passwordHash));
    const drawn = pictures ? await drawPictures(id, seed) : 0;
    report.push({ slug, phone, made: !there, drawn });
    ids.push(id);
  }
  await setPasswords(passwordHash);
  await openMarket();
  await recomputeMarketMetrics(ids);
  return { stores: report, pictures, owner: await seatOwner(settings.owner) };
}

/** Said on a public page (the run's log): no password, and no address but the made-up ones. */
async function main() {
  const settings = stagingSettings();
  const { stores, pictures, owner } = await seedStaging(settings);
  console.log(`[staging:seed] القاعدة: ${settings.database}`);
  for (const { slug, phone, made, drawn } of stores)
    console.log(
      `[staging:seed] /store/${slug} — ${made ? "أُنشئ" : "موجود من قبل"}، صور جديدة: ${drawn}، دخول التاجر برقم 0${phone.slice(4)}`
    );
  if (!pictures) console.log("[staging:seed] بلا صور: تخزين الصور غير مكتوب في الإعدادات.");
  console.log("[staging:seed] كلمة سرّ التجّار والزبائن هي المكتوبة في CODIQ_STAGING_PASSWORD.");
  console.log(`[staging:seed] حساب المالك: ${owner}`);
}

// Only the command writes; the suite that imports this file does not.
const invokedDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (invokedDirectly)
  main()
    .catch((error) => {
      console.error(`[staging:seed] ${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
