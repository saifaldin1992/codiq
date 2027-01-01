/**
 * ق-556 — everything comes back from the weekly copy when the first company's account is gone.
 *
 * The pictures and the usual dumps stand in one store; the weekly copy goes to a second one with
 * keys of its own. The first store is then shut down for good, and from the second alone the
 * database is restored into a new one and the pictures into a new bucket: every table holds the
 * same number of rows, every picture is the same bytes and the same type, and the built server
 * serves a shopper from them. Without the settings, or with a store that is not a second place,
 * the command refuses and writes nothing.
 *
 * Run (after `pnpm build`): pnpm backup:offsite:test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  CopyObjectCommand,
  CreateBucketCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";
import { applyAppRole } from "../scripts/apply-app-role.ts";
import { killTree } from "./helpers/child-process.mjs";
import { startMotoBucket, startMotoStore } from "./helpers/moto-bucket.mjs";
import { startWebServer, testDatabase, waitUntilUp } from "./helpers/web-server.mjs";

const testId = `offsite-${Date.now()}`;
const PICTURES = `codiq-${testId}`;
const DUMPS = `${PICTURES}-backups`;
const WEEKLY = `${PICTURES}-weekly`;
const first = await startMotoBucket(5242, PICTURES);
const second = await startMotoStore(5243, [WEEKLY]);
await first.s3.send(new CreateBucketCommand({ Bucket: DUMPS }));
const { dbUrl, prisma } = await testDatabase();

const USUAL = {
  CODIQ_BACKUP_S3_ENDPOINT: process.env.PRODUCT_S3_ENDPOINT,
  CODIQ_BACKUP_S3_BUCKET: DUMPS,
  CODIQ_BACKUP_S3_ACCESS_KEY_ID: "FIRSTDUMPS",
  CODIQ_BACKUP_S3_SECRET_ACCESS_KEY: "S3RVER",
};
const OFFSITE = {
  CODIQ_OFFSITE_S3_ENDPOINT: second.endpoint,
  CODIQ_OFFSITE_S3_REGION: "us-east-1",
  CODIQ_OFFSITE_S3_BUCKET: WEEKLY,
  CODIQ_OFFSITE_S3_ACCESS_KEY_ID: "SECONDSTORE",
  CODIQ_OFFSITE_S3_SECRET_ACCESS_KEY: "S3RVER",
};
const settings = {
  ...process.env,
  ...USUAL,
  ...OFFSITE,
  CODIQ_BACKUP_ENCRYPTION_KEY: `test-only-${"k".repeat(40)}`,
  CODIQ_POSTGRES_URL_UNPOOLED: dbUrl,
};

/** The command as the workflow, or the operator, runs it. */
async function run(script, args, env = {}) {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", `phase1-backend/scripts/${script}.ts`, ...args],
    { env: { ...settings, ...env } }
  );
  let said = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (said += text));
  const code = await new Promise((resolve) => child.on("close", resolve));
  return { code, said };
}
const done = (answer) => assert.equal(answer.code, 0, answer.said);

async function objects(s3, Bucket) {
  const page = await s3.send(new ListObjectsV2Command({ Bucket }));
  return (page.Contents ?? []).map((object) => object.Key).sort();
}
async function read(s3, Bucket, Key) {
  const stored = await s3.send(new GetObjectCommand({ Bucket, Key }));
  const body = Buffer.from(await stored.Body.transformToByteArray());
  return { type: stored.ContentType, body: body.toString("base64") };
}

/** Until nobody answers there any more. */
async function silent(url) {
  for (let left = 50; left > 0; left -= 1) {
    const gone = await fetch(url).then(
      () => false,
      () => true
    );
    if (gone) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${url} still answers`);
}

async function rowsEverywhere(url) {
  const db = new PrismaClient({ datasourceUrl: url });
  const tables = await db.$queryRaw`
    SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`;
  const counts = {};
  for (const { name } of tables) {
    const [row] = await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${name}"`);
    counts[name] = row.n;
  }
  await db.$disconnect();
  return counts;
}

/** A store on sale with one pictured product and a logo; answers the picture's public address. */
async function storeWithPictures() {
  const { addProductImages } = await import("../src/services/product-images.service.ts");
  const { subscribeMerchantToDefaultPlan } = await import("../src/services/entitlement.service.ts");
  const merchant = await prisma.merchant.create({
    data: { email: `${testId}@codiq.test`, passwordHash: "x".repeat(60), businessName: testId },
  });
  await subscribeMerchantToDefaultPlan(prisma, merchant.id);
  const logo = `logos/${testId}/logo.png`;
  await first.s3.send(
    new PutObjectCommand({ Bucket: PICTURES, Key: logo, Body: "logo", ContentType: "image/png" })
  );
  const store = await prisma.store.create({
    data: {
      merchantId: merchant.id,
      name: "متجر النسخة",
      slug: testId,
      defaultSubdomain: testId,
      logoObjectKey: logo,
      logoContentType: "image/png",
      logoByteSize: 4,
    },
  });
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: testId, name: "مزهريّة", priceIqd: 5000, stockQuantity: 2 },
  });
  const ground = { width: 900, height: 700, channels: 3, background: "#aa5533" };
  const buffer = await sharp({ create: ground }).png().toBuffer();
  const file = { buffer, mimetype: "image/png", size: buffer.length, originalname: "vase.png" };
  await addProductImages(store.id, product.id, [file]);
  const image = await prisma.productImage.findFirstOrThrow({ where: { productId: product.id } });
  return `/api/store/${testId}/products/${product.id}/images/${image.id}`;
}

async function refusals() {
  const cases = [
    ["no settings", Object.fromEntries(Object.keys(OFFSITE).map((n) => [n, ""])), /not configured/],
    ["a half of them", { CODIQ_OFFSITE_S3_BUCKET: "" }, /CODIQ_OFFSITE_S3_BUCKET unset/],
    [
      "the first store",
      { CODIQ_OFFSITE_S3_ENDPOINT: USUAL.CODIQ_BACKUP_S3_ENDPOINT },
      /Use another company's/,
    ],
    ["the first key", { CODIQ_OFFSITE_S3_ACCESS_KEY_ID: "FIRSTDUMPS" }, /a key of its own/],
  ];
  const all = cases.flatMap(([what, env, says]) =>
    ["backup-database", "backup-images"].map(async (script) => {
      const refused = await run(script, ["--offsite"], env);
      assert.equal(refused.code, 1, `${script}, ${what}: ${refused.said}`);
      assert.match(refused.said, says, `${script}, ${what}`);
    })
  );
  await Promise.all(all);
  for (const script of ["backup-database", "backup-images"])
    assert.match((await run(script, ["--offsit"])).said, /unknown argument «--offsit»/);
  assert.deepEqual(await objects(second.s3, WEEKLY), [], "and nothing was written");
}

/** One weekly run; answers what the second store then holds. */
async function weeklyCopy(pictures) {
  const recorded = await prisma.platformBackup.count();
  done(await run("backup-database", ["--offsite"]));
  done(await run("backup-images", ["--offsite"]));
  assert.equal(
    await prisma.platformBackup.count(),
    recorded,
    "the watch over the six-hourly copy is not told of this one"
  );
  const held = await objects(second.s3, WEEKLY);
  assert.equal(held.filter((key) => key.startsWith("db-backups/")).length, 1);
  assert.deepEqual(
    held.filter((key) => key.startsWith("pictures/")),
    pictures.map((key) => `pictures/${key}`)
  );
  assert.deepEqual(await objects(first.s3, DUMPS), [], "the usual place is not this run's");
  return held;
}

/** Supabase promises the object, not what is written beside it: the restore must not need it. */
async function forgetWhatIsBeside(held) {
  for (const Key of held) {
    const body = Buffer.from((await read(second.s3, WEEKLY, Key)).body, "base64");
    assert.equal(body.subarray(0, 8).toString(), "CODIQBK1", `${Key} is sealed`);
    await second.s3.send(
      new CopyObjectCommand({
        Bucket: WEEKLY,
        Key,
        CopySource: `${WEEKLY}/${Key}`,
        MetadataDirective: "REPLACE",
        Metadata: {},
      })
    );
  }
}

const copyName = `codiq_offsite_${Date.now().toString(36)}`;
const copyUrl = new URL(dbUrl);
copyUrl.pathname = `/${copyName}`;
let fresh, web;
let firstIsUp = true;
try {
  const picturePath = await storeWithPictures();
  const pictures = await objects(first.s3, PICTURES);
  assert.ok(pictures.length >= 3, "the sizes of a picture, and a logo");
  const originals = {};
  for (const key of pictures) originals[key] = await read(first.s3, PICTURES, key);
  const before = await rowsEverywhere(dbUrl);

  await refusals();
  await forgetWhatIsBeside(await weeklyCopy(pictures));

  // ---------- the first company is gone ----------
  await first.stop();
  firstIsUp = false;
  await silent(USUAL.CODIQ_BACKUP_S3_ENDPOINT);
  const target = ["--target", copyUrl.toString()];
  const latest = ["--key", "latest", ...target];
  const confirmed = ["--confirm-overwrite", `${copyUrl.hostname}/${copyName}`];
  await prisma.$executeRawUnsafe(`CREATE DATABASE "${copyName}"`);
  assert.equal((await run("restore-database", [...latest, ...confirmed])).code, 1);

  const unconfirmed = await run("restore-database", ["--offsite", ...latest]);
  assert.match(unconfirmed.said, /refusing to write/);
  done(await run("restore-database", ["--offsite", ...latest, ...confirmed]));
  assert.deepEqual(await rowsEverywhere(copyUrl.toString()), before, "every row of every table");

  // ---------- a new bucket, filled from the copy ----------
  const NEW = `${PICTURES}-new`;
  fresh = await startMotoStore(5244, [NEW]);
  const now = {
    PRODUCT_S3_ENDPOINT: fresh.endpoint,
    PRODUCT_S3_BUCKET: NEW,
    CODIQ_POSTGRES_URL: copyUrl.toString(),
    DATABASE_URL: copyUrl.toString(),
    CODIQ_POSTGRES_URL_UNPOOLED: copyUrl.toString(),
  };
  done(await run("restore-images", ["--offsite"], now));
  assert.deepEqual(await objects(fresh.s3, NEW), [], "looking writes nothing");
  done(await run("restore-images", ["--offsite", "--write"], now));
  assert.deepEqual(await objects(fresh.s3, NEW), pictures);
  for (const key of pictures)
    assert.deepEqual(await read(fresh.s3, NEW, key), originals[key], `${key}: bytes and type`);

  // ---------- and the site stands on them ----------
  await applyAppRole(copyUrl.toString(), process.env.CODIQ_APP_DB_PASSWORD);
  const storage = { PRODUCT_S3_ENDPOINT: fresh.endpoint, PRODUCT_S3_BUCKET: NEW };
  let base;
  ({ web, base } = startWebServer({ port: 3406, dbUrl: copyUrl.toString(), env: storage }));
  await waitUntilUp(`${base}/api/ready`);
  const shown = await fetch(`${base}${picturePath}`);
  assert.equal(shown.status, 200, "a shopper sees the picture");
  assert.match(shown.headers.get("content-type"), /^image\//);
  console.log(
    JSON.stringify({ suite: "offsite-copy", status: "passed", pictures: pictures.length })
  );
} finally {
  if (web) await killTree(web);
  await prisma.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${copyName}" WITH (FORCE)`);
  await prisma.$disconnect();
  if (firstIsUp) await first.stop();
  await second.stop();
  if (fresh) await fresh.stop();
}
