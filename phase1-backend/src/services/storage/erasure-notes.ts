/**
 * ق-420 — «this account was deleted», written outside the database.
 *
 * A database restored from an older copy brings the account back, and nothing inside it can say
 * so. These notes can: one small object per erasure, named by the account's id and holding no
 * name, no phone and no address. The worker reads them and deletes again whatever came back.
 */
import { DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand } from "@aws-sdk/client-s3";
import { client, s3Config } from "./bucket.js";

export type ErasedKind = "shopper" | "customer";
export type ErasureNote = { kind: ErasedKind; id: string };

const PREFIX = "erasures/";
const KEY = /^erasures\/(shopper|customer)\/([0-9a-f-]{36})$/;

export async function putErasureNote({ kind, id }: ErasureNote) {
  const config = s3Config();
  await client(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: `${PREFIX}${kind}/${id}`,
      Body: JSON.stringify({ kind, id }),
      ContentType: "application/json",
    })
  );
}

/** Every note, a page at a time. */
export async function* erasureNotes(): AsyncGenerator<ErasureNote[]> {
  const config = s3Config();
  let next: string | undefined;
  do {
    const page = await client(config).send(
      new ListObjectsV2Command({ Bucket: config.bucket, Prefix: PREFIX, ContinuationToken: next })
    );
    yield (page.Contents ?? []).flatMap((object) => {
      const found = KEY.exec(object.Key ?? "");
      return found ? [{ kind: found[1] as ErasedKind, id: found[2] }] : [];
    });
    next = page.NextContinuationToken;
  } while (next);
}

/** Deletes the objects, or throws: a caller that must know they are gone tries again. */
export async function deleteObjectsOrThrow(objectKeys: readonly string[]) {
  if (!objectKeys.length) return;
  const config = s3Config();
  for (const Key of objectKeys)
    await client(config).send(new DeleteObjectCommand({ Bucket: config.bucket, Key }));
}
