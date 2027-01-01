/**
 * ق-431 — the two buckets the pictures' second copy stands between: the one the platform serves
 * from, and the separate one, with keys of its own, that also holds the database's dumps.
 */
import { ListObjectsV2Command, type S3Client } from "@aws-sdk/client-s3";
import { client as pictureClient, s3Config } from "../services/storage/bucket.js";
import { BACKUP_POLICY } from "./backup-policy.js";
import { backupPlace } from "./backup-place.js";
import { backupClient } from "./backup-storage.js";

const { copies, gone, neverCopied } = BACKUP_POLICY.pictures;

/** Said by whoever stores them; kept beside the copy, so what is put back is served the same. */
export const CONTENT_TYPE = "codiq-content-type";
/** «This account was deleted» (ق-420): copied like a picture, kept for good. */
export const ERASURE_NOTES = "erasures/";

export function pictureBuckets(offsite = false) {
  const pictures = s3Config();
  const { storage, pictureMinutes } = backupPlace(offsite);
  const same = storage.endpoint === pictures.endpoint && storage.bucket === pictures.bucket;
  if (storage.failureDomain === "shared-with-product-images" || same)
    throw new Error(
      "[pictures] a second copy needs a second place: set the CODIQ_BACKUP_S3_* variables to a " +
        "bucket other than the pictures' own."
    );
  return {
    pictures: { client: pictureClient(pictures), bucket: pictures.bucket },
    copies: { client: backupClient(storage), storage },
    minutes: pictureMinutes,
  };
}

/** Every object under `prefix`, by its name without it, and when it was written. */
export async function objectsUnder(client: S3Client, bucket: string, prefix = "") {
  const found = new Map<string, Date>();
  let next: string | undefined;
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: next })
    );
    for (const object of page.Contents ?? [])
      if (object.Key) found.set(object.Key.slice(prefix.length), object.LastModified ?? new Date());
    next = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (next);
  return found;
}

/** False for what the platform keeps for a moment and nowhere else. */
export const mayHaveACopy = (key: string) => !neverCopied.some((prefix) => key.startsWith(prefix));

/** The pictures that have copies: what this tooling writes is not one of them, wherever it lies. */
export async function storedPictures(client: S3Client, bucket: string) {
  const found = await objectsUnder(client, bucket);
  const ours = [BACKUP_POLICY.objectPrefix, copies, gone];
  for (const key of Array.from(found.keys()))
    if (!mayHaveACopy(key) || ours.some((prefix) => key.startsWith(prefix))) found.delete(key);
  return found;
}

/** Runs `work` over `items`, a few at a time, until they end or `mayStart` says stop. */
export async function fewAtATime<T>(
  items: readonly T[],
  work: (item: T) => Promise<void>,
  mayStart: () => boolean = () => true
) {
  let at = 0;
  const line = async () => {
    while (at < items.length && mayStart()) {
      const item = items[at]!;
      at += 1;
      await work(item);
    }
  };
  await Promise.all(Array.from({ length: BACKUP_POLICY.pictures.atOnce }, line));
  return items.length - at;
}
