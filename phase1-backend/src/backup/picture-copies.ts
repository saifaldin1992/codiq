/**
 * ق-431 — every stored picture has a second copy, encrypted, in the separate backup bucket.
 *
 * A picture never changes at its address, so a run copies only what has no copy yet. A picture
 * that is gone from the platform keeps its copy for as long as a database dump that names it
 * (thirty days), then the copy goes too — a deletion is a deletion everywhere. When many go at
 * once a person is told; when most are gone it is the bucket that is lost, and nothing is deleted.
 *
 * ق-289 — a merchant's identity document is read and deleted: it has no copy, and one found among
 * the copies is deleted before anything else.
 */
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";
import { currentBackupKey, encryptBackupStream } from "./backup-envelope.js";
import { assertOutside } from "./backup-place.js";
import { BACKUP_POLICY } from "./backup-policy.js";
import { spoolCiphertext, uploadBackup } from "./backup-storage.js";
import {
  CONTENT_TYPE,
  ERASURE_NOTES,
  fewAtATime,
  mayHaveACopy,
  objectsUnder,
  pictureBuckets,
  storedPictures,
} from "./picture-storage.js";

const { copies, gone, goneInOneRun, lostShare } = BACKUP_POLICY.pictures;
const DAY = 24 * 60 * 60 * 1000;

type Buckets = ReturnType<typeof pictureBuckets>;

const vanished = (error: unknown) => (error as { name?: string })?.name === "NoSuchKey";

/** False when the picture was deleted between the listing and now. */
async function copyOne(buckets: Buckets, picture: string) {
  const { pictures } = buckets;
  const stored = await pictures.client
    .send(new GetObjectCommand({ Bucket: pictures.bucket, Key: picture }))
    .catch((error: unknown) => {
      if (vanished(error)) return null;
      throw error;
    });
  if (!stored?.Body) return false;
  const contentType = stored.ContentType ?? "application/octet-stream";
  const sealed = await spoolCiphertext(
    encryptBackupStream(stored.Body as Readable, currentBackupKey(), { contentType })
  );
  try {
    await uploadBackup(
      buckets.copies.client,
      buckets.copies.storage,
      `${copies}${picture}`,
      sealed,
      { [CONTENT_TYPE]: contentType }
    );
  } finally {
    await sealed.cleanup();
  }
  return true;
}

/** What to note, what to take back and what to delete, decided apart from doing any of it. */
function decideGone(
  pictures: ReadonlyMap<string, Date>,
  copied: ReadonlyMap<string, Date>,
  noted: ReadonlyMap<string, Date>,
  now: Date
) {
  const missing = Array.from(copied.keys()).filter(
    (key) => !pictures.has(key) && !key.startsWith(ERASURE_NOTES)
  );
  const newlyGone = missing.filter((key) => !noted.has(key));
  const back = Array.from(noted.keys()).filter((key) => pictures.has(key));
  const lost = missing.length > goneInOneRun.count && missing.length > copied.size * lostShare;
  const manyAtOnce =
    newlyGone.length > goneInOneRun.count && newlyGone.length > copied.size * goneInOneRun.share;
  const cutoff = now.getTime() - BACKUP_POLICY.retentionDays * DAY;
  const forget = lost
    ? []
    : missing.filter((key) => (noted.get(key)?.getTime() ?? Infinity) < cutoff);
  return { missing, newlyGone, back, forget, askAPerson: lost || manyAtOnce };
}

const deletedFrom =
  ({ client, storage }: Buckets["copies"]) =>
  (key: string) =>
    client.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key: key }));

/** The copies and the notes, without those of what has no copy: they are deleted here. */
async function copiesThatMayStay(buckets: Buckets) {
  const { client, storage } = buckets.copies;
  const remove = deletedFrom(buckets.copies);
  const kept = async (prefix: string) => {
    const found = await objectsUnder(client, storage.bucket, prefix);
    const barred = Array.from(found.keys()).filter((key) => !mayHaveACopy(key));
    await fewAtATime(barred, async (key) => {
      await remove(`${prefix}${key}`);
      found.delete(key);
    });
    return { found, barred: barred.length };
  };
  const [copied, noted] = await Promise.all([kept(copies), kept(gone)]);
  return { copied: copied.found, noted: noted.found, neverCopied: copied.barred };
}

async function followDeletions(buckets: Buckets, decided: ReturnType<typeof decideGone>) {
  const { client, storage } = buckets.copies;
  const remove = deletedFrom(buckets.copies);
  await fewAtATime(decided.newlyGone, async (key) => {
    await client.send(
      new PutObjectCommand({ Bucket: storage.bucket, Key: `${gone}${key}`, Body: "gone" })
    );
  });
  await fewAtATime(decided.back, async (key) => {
    await remove(`${gone}${key}`);
  });
  await fewAtATime(decided.forget, async (key) => {
    await remove(`${copies}${key}`);
    await remove(`${gone}${key}`);
  });
}

/** One run: copy what has no copy, then follow what was deleted. */
export async function copyPictures(now = new Date(), offsite = false) {
  const buckets = pictureBuckets(offsite);
  if (offsite) assertOutside(buckets.copies.storage);
  currentBackupKey(); // refuse before anything is read, not at the first picture
  const { copied, noted, neverCopied } = await copiesThatMayStay(buckets);
  const stored = await storedPictures(buckets.pictures.client, buckets.pictures.bucket);
  const until = Date.now() + buckets.minutes * 60 * 1000;
  let copiedNow = 0;
  const failures: string[] = [];
  const waiting = Array.from(stored.keys()).filter((key) => !copied.has(key));
  const left = await fewAtATime(
    waiting,
    async (picture) => {
      try {
        if (await copyOne(buckets, picture)) copiedNow += 1;
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
    },
    () => Date.now() < until
  );
  const decided = decideGone(stored, copied, noted, now);
  await followDeletions(buckets, decided);
  return {
    pictures: stored.size,
    copiedNow,
    leftForNextRun: left,
    failed: failures.length,
    firstFailure: failures[0] ?? null,
    gone: decided.missing.length,
    newlyGone: decided.newlyGone.length,
    cameBack: decided.back.length,
    copiesDeleted: decided.forget.length,
    neverCopied,
    askAPerson: decided.askAPerson,
  };
}
