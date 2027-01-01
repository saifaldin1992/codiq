/**
 * Review batch 15 — where the backups go, decided from the environment, and refused when unsure.
 *
 * A dedicated backup destination that is HALF configured must never fall back silently to the
 * product-image bucket: believing the dumps are isolated when they share a bucket is worse
 * than knowing they do. This holds that refusal, the shared fallback when no dedicated
 * variable is set at all, and the spool that measures what it writes — paths no suite took.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const { resolveBackupStorage, selectExpiredBackups, spoolCiphertext, backupObjectKey } =
  await import("../src/backup/backup-storage.ts");

const SHARED = {
  PRODUCT_S3_ENDPOINT: "https://s3.shared",
  PRODUCT_S3_BUCKET: "products",
  PRODUCT_S3_ACCESS_KEY_ID: "a",
  PRODUCT_S3_SECRET_ACCESS_KEY: "s",
};
const DEDICATED = {
  CODIQ_BACKUP_S3_ENDPOINT: "https://s3.backups",
  CODIQ_BACKUP_S3_BUCKET: "dumps",
  CODIQ_BACKUP_S3_ACCESS_KEY_ID: "b",
  CODIQ_BACKUP_S3_SECRET_ACCESS_KEY: "t",
};

// no dedicated variable: the product bucket, named as a shared failure domain
const shared = resolveBackupStorage(SHARED);
assert.deepEqual([shared.bucket, shared.failureDomain], ["products", "shared-with-product-images"]);
assert.equal(shared.region, "us-east-1", "the region defaults");
assert.equal(shared.forcePathStyle, true);
assert.equal(
  resolveBackupStorage({ ...SHARED, PRODUCT_S3_FORCE_PATH_STYLE: "false" }).forcePathStyle,
  false
);

// every dedicated variable: its own bucket and domain
const dedicated = resolveBackupStorage({ ...SHARED, ...DEDICATED, CODIQ_BACKUP_S3_REGION: "eu-1" });
assert.deepEqual(
  [dedicated.bucket, dedicated.failureDomain, dedicated.region],
  ["dumps", "dedicated", "eu-1"]
);

// ONE dedicated variable set: refused, never the product bucket
assert.throws(
  () => resolveBackupStorage({ ...SHARED, CODIQ_BACKUP_S3_BUCKET: "dumps" }),
  /DEDICATED backup destination is half-configured: .*CODIQ_BACKUP_S3_ENDPOINT/
);
// nothing configured at all: refused, naming the variables
assert.throws(() => resolveBackupStorage({}), /not configured: PRODUCT_S3_ENDPOINT/);
assert.throws(
  () => resolveBackupStorage({ ...SHARED, PRODUCT_S3_BUCKET: "  " }),
  /PRODUCT_S3_BUCKET/
);

// the object key sorts by time and carries no characters a bucket would refuse
const instant = new Date(Math.floor(Date.now() / 1000) * 1000 + 456);
const stamp = instant.toISOString().slice(0, 19).replace(/:/g, "-");
assert.ok(
  backupObjectKey(instant).endsWith(`${stamp}Z.codiq-pgdump.enc`),
  backupObjectKey(instant)
);
assert.doesNotMatch(backupObjectKey(instant), /[:.]\d{3}Z/, "no colons, no milliseconds");

// the spool writes what it was given, and says how much and its digest
async function* chunks() {
  yield Buffer.from("first ");
  yield Buffer.from("second");
}
const spooled = await spoolCiphertext(chunks());
const written = await readFile(spooled.file);
assert.equal(written.toString(), "first second");
assert.equal(spooled.bytes, 12);
assert.equal(spooled.sha256, createHash("sha256").update("first second").digest("hex"));
await spooled.cleanup();
await assert.rejects(readFile(spooled.file), { code: "ENOENT" }, "cleanup removes it");

// ق-579: the weekly copy's store — whole or refused, another company's, and with its own key
const { assertOutside, backupPlace } = await import("../src/backup/backup-place.ts");
const OFFSITE = {
  CODIQ_OFFSITE_S3_ENDPOINT: "https://ref.storage.supabase.co/storage/v1/s3",
  CODIQ_OFFSITE_S3_REGION: "eu-central-1",
  CODIQ_OFFSITE_S3_BUCKET: "weekly",
  CODIQ_OFFSITE_S3_ACCESS_KEY_ID: "o",
  CODIQ_OFFSITE_S3_SECRET_ACCESS_KEY: "k",
};
const weekly = backupPlace(true, { ...SHARED, ...DEDICATED, ...OFFSITE });
assert.deepEqual(
  [weekly.storage.bucket, weekly.storage.region, weekly.storage.failureDomain],
  ["weekly", "eu-central-1", "offsite"]
);
assert.equal(backupPlace(false, { ...SHARED, ...DEDICATED, ...OFFSITE }).storage.bucket, "dumps");
for (const name of Object.keys(OFFSITE))
  assert.throws(
    () => backupPlace(true, { ...SHARED, ...DEDICATED, ...OFFSITE, [name]: " " }),
    (error) => error.message.includes(`not configured: ${name} unset`),
    "no other store is used in its place"
  );
const R2 = { PRODUCT_S3_ENDPOINT: "https://one.r2.cloudflarestorage.com" };
assertOutside(weekly.storage, { ...SHARED, ...DEDICATED, ...R2 });
const beside = { ...weekly.storage, endpoint: "https://two.eu.r2.cloudflarestorage.com" };
assert.throws(() => assertOutside(beside, R2), /cloudflarestorage\.com, where PRODUCT_S3_/);
assert.throws(
  () => assertOutside(weekly.storage, { CODIQ_BACKUP_S3_ACCESS_KEY_ID: "o" }),
  /a key of its own, not CODIQ_BACKUP_S3_/
);

// a month of weekly copies is kept, and never fewer than four whatever the dates say
const DAY = 24 * 60 * 60 * 1000;
const copyAged = (days) => {
  const lastModified = new Date(Date.now() - days * DAY);
  return { key: backupObjectKey(lastModified), bytes: 1, lastModified };
};
const agesDeleted = (ages) =>
  selectExpiredBackups(ages.map(copyAged), new Date(), weekly.minimumKeptCopies).length;
assert.equal(agesDeleted([0, 7, 14, 21, 28, 35, 42]), 2);
assert.equal(agesDeleted([60, 67, 74, 81]), 0);

console.log(JSON.stringify({ suite: "backup-storage", status: "passed" }));
