/**
 * 20-2: the two order lists are the ONE pair that already carried an encoded
 * cursor before this branch — `base64url({id, createdAt})`, with no version and
 * no list kind. That payload is what a merchant's open browser tab is still
 * holding, so it is decoded here, once, and mapped onto the shared shape rather
 * than being refused. It is deliberately NOT in `list-page.ts`: this is the
 * only list that ever minted it, and the day it can no longer be in flight this
 * function and its two call sites are the whole of the deletion.
 */
export function legacyOrderCursor(raw: string): { value: Date; id: string } | undefined {
  let decoded: { id?: unknown; createdAt?: unknown };
  try {
    decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    return undefined;
  }
  if (typeof decoded?.id !== "string" || typeof decoded?.createdAt !== "string") return undefined;
  const createdAt = new Date(decoded.createdAt);
  if (Number.isNaN(createdAt.valueOf())) return undefined;
  return { value: createdAt, id: decoded.id };
}
