/**
 * ق-431 — pictures put back from their second copy.
 *
 * What comes back is what a row in the database still points to and the bucket no longer has:
 * never over a picture that is there, and never a picture nobody has any more — a product that was
 * deleted, an account that was erased. After a database is restored, that is exactly the set of
 * pictures its rows are missing.
 */
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "../db/prisma.js";
import { identityPictureKeys } from "../modules/platform-identity/index.js";
import { productImageObjectKeys } from "../services/storage/products.js";
import { readWorkFile } from "../services/work/files.js";
import { backupKeyring, decryptBackupStream } from "./backup-envelope.js";
import { BACKUP_POLICY } from "./backup-policy.js";
import { fetchBackup, spoolCiphertext } from "./backup-storage.js";
import {
  CONTENT_TYPE,
  ERASURE_NOTES,
  fewAtATime,
  mayHaveACopy,
  objectsUnder,
  pictureBuckets,
  storedPictures,
} from "./picture-storage.js";

const { copies } = BACKUP_POLICY.pictures;
const PAGE = 5000;

/** Every column that holds a picture's address, asked of the database itself: `…object_key`. */
async function pictureColumns() {
  return prisma.$queryRaw<{ table: string; column: string }[]>`
    SELECT quote_ident(table_name) AS "table", quote_ident(column_name) AS "column"
      FROM information_schema.columns
     WHERE table_schema = 'public' AND data_type = 'text'
       AND right(column_name, 10) = 'object_key'
     ORDER BY 1, 2`;
}

/** Every picture a row points to, a page at a time. */
async function* picturesPointedTo(): AsyncGenerator<string[]> {
  for (const { table, column } of await pictureColumns()) {
    const sizes = table === "product_images" ? "variant_set" : "0";
    let after = "";
    for (;;) {
      // Both names come from the database's own catalogue, quoted by it.
      const rows = await prisma.$queryRawUnsafe<{ objectKey: string; variantSet: number }[]>(
        `SELECT ${column} AS "objectKey", ${sizes} AS "variantSet" FROM ${table}
          WHERE ${column} > $1 ORDER BY ${column} LIMIT ${PAGE}`,
        after
      );
      if (!rows.length) break;
      yield rows.flatMap((row) => productImageObjectKeys(row));
      after = rows[rows.length - 1]!.objectKey;
    }
  }
  yield await identityPictureKeys();
}

type Buckets = ReturnType<typeof pictureBuckets>;

async function putBack(buckets: Buckets, picture: string) {
  const { client, storage } = buckets.copies;
  const copy = await fetchBackup(client, storage, `${copies}${picture}`);
  let sealedType: string | undefined;
  const opened = await spoolCiphertext(
    decryptBackupStream(copy.body, backupKeyring(), (header) => {
      sealedType = header.contentType;
    })
  );
  try {
    await buckets.pictures.client.send(
      new PutObjectCommand({
        Bucket: buckets.pictures.bucket,
        Key: picture,
        Body: readWorkFile(opened.file),
        ContentLength: opened.bytes,
        // Copies made before ق-556 say it beside the object alone.
        ContentType: sealedType ?? copy.metadata[CONTENT_TYPE] ?? "application/octet-stream",
      })
    );
  } finally {
    await opened.cleanup();
  }
}

interface Wanted {
  only?: string;
  write: boolean;
  offsite?: boolean;
}

/** Looks, and with `write` puts back; `only` narrows it to one picture. */
export async function restorePictures({ only, write, offsite }: Wanted) {
  const buckets = pictureBuckets(offsite);
  backupKeyring();
  const [present, copied] = await Promise.all([
    storedPictures(buckets.pictures.client, buckets.pictures.bucket),
    objectsUnder(buckets.copies.client, buckets.copies.storage.bucket, copies),
  ]);
  const missing = new Set<string>();
  let pointedTo = 0;
  for await (const page of picturesPointedTo())
    for (const picture of page) {
      if (!mayHaveACopy(picture) || (only && picture !== only)) continue;
      pointedTo += 1;
      if (!present.has(picture)) missing.add(picture);
    }
  if (only && !pointedTo) throw new Error("[pictures] no row in the database points to it.");
  // The notes of deleted accounts are nobody's row, and the worker needs every one of them.
  if (!only)
    for (const key of Array.from(copied.keys()))
      if (key.startsWith(ERASURE_NOTES) && !present.has(key)) missing.add(key);
  const found = Array.from(missing).filter((key) => copied.has(key));
  if (write) await fewAtATime(found, (picture) => putBack(buckets, picture));
  return {
    pointedTo,
    missing: missing.size,
    haveACopy: found.length,
    putBack: write ? found.length : 0,
  };
}
