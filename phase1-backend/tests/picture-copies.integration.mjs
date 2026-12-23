/**
 * ق-431 — a picture deleted from the storage comes back from its second copy.
 *
 *   1. `pnpm backup:images` copies every picture once, encrypted, into the separate bucket; it
 *      refuses to run when there is no separate bucket.
 *   2. `pnpm restore:images` says what is missing; `--write` puts it back byte for byte, and the
 *      site serves it again. It writes over nothing.
 *   3. A picture nobody has any more does not come back.
 *   4. The copy of a deleted picture lives thirty days, then goes; one that returned is kept.
 *   5. Many gone at once: the run fails, so a person looks. Most gone: nothing is deleted.
 *   6. The notes of deleted accounts are copied, always come back, and never expire.
 *   7. A merchant's identity document has no copy (ق-289), and one found there goes at once.
 *
 * Run: pnpm backup:pictures
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { startTestApi } from "./helpers/json-app.mjs";
import { merchantWithOneStore } from "./helpers/merchant-sign-in.mjs";
import { startMotoBucket } from "./helpers/moto-bucket.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const testId = `piccopy-${Date.now()}`;
const DAY = 24 * 60 * 60 * 1000;
const bucket = await startMotoBucket(4632, `codiq-${testId}`);
const { s3 } = bucket;
const spare = `codiq-${testId}-copies`;
await s3.send(new CreateBucketCommand({ Bucket: spare }));
process.env.CODIQ_BACKUP_ENCRYPTION_KEY = `test-only-${"k".repeat(40)}`;
const dedicated = {
  CODIQ_BACKUP_S3_ENDPOINT: process.env.PRODUCT_S3_ENDPOINT,
  CODIQ_BACKUP_S3_BUCKET: spare,
  CODIQ_BACKUP_S3_ACCESS_KEY_ID: "S3RVER",
  CODIQ_BACKUP_S3_SECRET_ACCESS_KEY: "S3RVER",
};
Object.assign(process.env, dedicated);

const { prisma, server, base, request } = await startTestApi(
  "picture-copies-test-secret-only-not-for-production"
);
const { copyPictures } = await import("../src/backup/picture-copies.ts");

const put = (Key, Body, ContentType = "image/webp") =>
  s3.send(new PutObjectCommand({ Bucket: bucket.bucket, Key, Body, ContentType }));
const lose = (Key) => s3.send(new DeleteObjectCommand({ Bucket: bucket.bucket, Key }));
async function read(Bucket, Key) {
  const stored = await s3.send(new GetObjectCommand({ Bucket, Key }));
  return { type: stored.ContentType, body: Buffer.from(await stored.Body.transformToByteArray()) };
}
async function names(Bucket) {
  const page = await s3.send(new ListObjectsV2Command({ Bucket }));
  return (page.Contents ?? []).map((object) => object.Key).sort();
}
/** The command as an operator runs it. */
function run(script, args = [], env = {}) {
  const child = spawnSync(process.execPath, ["--import", "tsx", script, ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  const line = child.stdout.split("\n").find((text) => text.startsWith("{"));
  return { code: child.status, answer: line ? JSON.parse(line) : null, said: child.stderr };
}
const backup = (env) => run("phase1-backend/scripts/backup-images.ts", [], env);
const restore = (...args) => run("phase1-backend/scripts/restore-images.ts", args);

try {
  const store = await merchantWithOneStore(request, prisma, {
    testId,
    tag: "a",
    phone: `+96477${String(Date.now()).slice(-8)}`,
    password: "PictureCopies!2026",
  });
  const product = await prisma.product.create({
    data: { storeId: store.id, sku: testId, name: "مزهريّة", priceIqd: 5000, stockQuantity: 2 },
  });
  const sharp = (await import("sharp")).default;
  const photo = await sharp({
    create: { width: 1000, height: 800, channels: 3, background: "#aa5533" },
  })
    .jpeg()
    .toBuffer();
  const form = new FormData();
  form.append("images", new Blob([photo], { type: "image/jpeg" }), "vase.jpg");
  const uploaded = await fetch(
    `${base}/merchant/stores/${store.slug}/catalog/products/${product.id}/images`,
    {
      method: "POST",
      headers: { origin: base, authorization: `Bearer ${store.token}` },
      body: form,
    }
  );
  assert.equal(uploaded.status, 201, await uploaded.text());
  const image = await prisma.productImage.findFirstOrThrow({ where: { productId: product.id } });
  const logo = `logos/${store.id}/logo.png`;
  await put(logo, Buffer.from("the logo"), "image/png");
  await prisma.store.update({
    where: { id: store.id },
    data: { logoObjectKey: logo, logoContentType: "image/png", logoByteSize: 8 },
  });
  const note = "erasures/shopper/11111111-1111-4111-8111-111111111111";
  await put(note, "{}", "application/json");
  const orphan = `products/${store.id}/gone/orphan.webp`;
  await put(orphan, "a product that was deleted");
  const stored = await names(bucket.bucket);
  assert.equal(stored.length, 6, "three sizes, a logo, a note and an orphan");

  // ---------- 1. the copy ----------
  const alone = Object.fromEntries(Object.keys(dedicated).map((name) => [name, ""]));
  const refused = backup(alone);
  assert.equal(refused.code, 1);
  assert.match(refused.said, /a second copy needs a second place/);
  assert.equal(
    backup({ CODIQ_BACKUP_S3_BUCKET: bucket.bucket }).code,
    1,
    "the pictures' own bucket is not a second place"
  );
  assert.deepEqual(await names(bucket.bucket), stored, "and nothing was written there");

  const first = backup();
  assert.equal(first.code, 0, first.said);
  assert.equal(first.answer.pictureCopies.copiedNow, 6);
  assert.deepEqual(
    await names(spare),
    stored.map((key) => `pictures/${key}`)
  );
  const sealed = await read(spare, `pictures/${logo}`);
  assert.ok(!sealed.body.includes("the logo"), "a copy is unreadable without the backup key");
  assert.equal(backup().answer.pictureCopies.copiedNow, 0, "a picture is copied once");

  // ---------- 2. lost, and put back ----------
  const picturePath = `/store/${store.slug}/products/${product.id}/images/${image.id}`;
  const before = await fetch(`${base}${picturePath}`);
  assert.equal(before.status, 200);
  const bytes = Buffer.from(await before.arrayBuffer());
  const originals = new Map();
  for (const key of stored) originals.set(key, await read(bucket.bucket, key));
  const elsewhere = restore().answer.pictureRestore.missing; // rows other suites left behind
  for (const key of stored) await lose(key);
  assert.notEqual((await fetch(`${base}${picturePath}`)).status, 200, "the picture is gone");

  const looked = restore();
  assert.equal(looked.code, 0, looked.said);
  const { missing } = looked.answer.pictureRestore;
  assert.equal(missing - elsewhere, 5, "three sizes, the logo and the note");
  assert.equal(looked.answer.pictureRestore.haveACopy, 5);
  assert.deepEqual(await names(bucket.bucket), [], "looking writes nothing");

  assert.equal(restore("--write", "--key", logo).answer.pictureRestore.putBack, 1);
  assert.deepEqual(await names(bucket.bucket), [logo], "one picture, when one is named");
  await put(logo, "a newer logo", "image/png");
  assert.equal(restore("--write").answer.pictureRestore.putBack, 4);
  const returned = stored.filter((key) => key !== orphan);
  assert.deepEqual(await names(bucket.bucket), returned);
  for (const key of returned) {
    const now = await read(bucket.bucket, key);
    assert.equal(now.type, originals.get(key).type, `${key} is served as what it was`);
    if (key === logo) assert.equal(String(now.body), "a newer logo", "what is there stays");
    else assert.ok(now.body.equals(originals.get(key).body), `${key} byte for byte`);
  }
  const after = await fetch(`${base}${picturePath}`);
  assert.equal(after.status, 200, "and the site serves it again");
  assert.ok(Buffer.from(await after.arrayBuffer()).equals(bytes));

  // ---------- 3. what nobody has any more ----------
  const nobody = restore("--write", "--key", orphan);
  assert.equal(nobody.code, 1);
  assert.match(nobody.said, /no row in the database points to it/);
  assert.equal(restore("--wrte").code, 1, "a misspelled flag is refused");

  // ---------- 4. thirty days ----------
  const gone = await copyPictures();
  assert.deepEqual([gone.newlyGone, gone.copiesDeleted, gone.askAPerson], [1, 0, false]);
  assert.ok((await names(spare)).includes(`pictures-gone/${orphan}`));
  await copyPictures(new Date(Date.now() + 29 * DAY));
  assert.ok((await names(spare)).includes(`pictures/${orphan}`), "kept for a month");
  await put(orphan, "a product that was deleted");
  assert.equal((await copyPictures()).cameBack, 1);
  assert.ok(!(await names(spare)).includes(`pictures-gone/${orphan}`), "it is not gone after all");
  await lose(orphan);
  await copyPictures();
  assert.equal((await copyPictures(new Date(Date.now() + 31 * DAY))).copiesDeleted, 1);
  assert.deepEqual(
    (await names(spare)).filter((key) => key.includes("orphan")),
    [],
    "and then nothing of it is left"
  );

  // ---------- 6. the notes ----------
  await lose(note);
  await copyPictures();
  await copyPictures(new Date(Date.now() + 400 * DAY));
  assert.ok((await names(spare)).includes(`pictures/${note}`), "a note never expires");
  assert.equal(restore("--write").answer.pictureRestore.putBack, 1);

  // ---------- 7. identity documents ----------
  const paper = `market/identity/${store.id}/paper.webp`;
  await put(paper, "a merchant's document");
  await prisma.storeIdentityRequest.create({
    data: {
      storeId: store.id,
      documentKind: "national_id",
      documentNumber: "123456",
      objectKey: paper,
      contentType: "image/webp",
    },
  });
  const older = "market/identity/another-store/older.webp";
  for (const Key of [`pictures/${older}`, `pictures-gone/${older}`])
    await s3.send(new PutObjectCommand({ Bucket: spare, Key, Body: "an earlier copy" }));
  const papers = await copyPictures();
  assert.deepEqual([papers.copiedNow, papers.neverCopied, papers.newlyGone], [0, 1, 0]);
  assert.deepEqual(
    (await names(spare)).filter((key) => key.includes("market/identity/")),
    [],
    "no copy of a document, and no note of one"
  );
  assert.ok(
    (await names(bucket.bucket)).includes(paper),
    "the document itself waits for its answer"
  );
  assert.equal((await copyPictures()).copiedNow, 0, "not copied by the next run either");
  assert.equal(restore().answer.pictureRestore.missing, elsewhere, "nothing looks for its copy");
  await lose(paper);
  assert.equal(restore().answer.pictureRestore.missing, elsewhere, "even when it is gone");

  // ---------- 5. many at once ----------
  const many = Array.from({ length: 60 }, (_, n) => `products/${store.id}/many/${n}.webp`);
  for (const key of many) await put(key, key);
  assert.equal((await copyPictures()).copiedNow, 60);
  for (const key of many.slice(0, 25)) await lose(key);
  const alarm = backup();
  assert.equal(alarm.code, 1, "a person is told");
  assert.match(alarm.said, /25 pictures are gone, 25 of them new/);
  assert.equal(backup().code, 0, "once");
  for (const key of many.slice(25)) await lose(key);
  const lost = await copyPictures(new Date(Date.now() + 31 * DAY));
  assert.deepEqual(
    [lost.askAPerson, lost.copiesDeleted],
    [true, 0],
    "a lost bucket deletes nothing"
  );
  assert.equal(backup().code, 1, "and is said at every run");

  // Every address of a stored file has a column the restore reads.
  const schema = readFileSync(path.join(root, "prisma", "schema.prisma"), "utf8");
  const addresses = schema
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    .filter(([field, type]) => /objectKey$/i.test(field) && /^String\??$/.test(type));
  assert.ok(addresses.length >= 13, `${addresses.length} columns`);
  for (const words of addresses)
    assert.ok(
      words.some((word) => word.startsWith("@map(") && word.endsWith('object_key")')),
      `${words[0]}'s column is named …object_key`
    );

  console.log(JSON.stringify({ suite: "picture-copies", status: "passed" }));
} finally {
  server.close();
  await prisma.$disconnect();
  bucket.stop();
}
