/**
 * ق-507 — a stored picture as a shared link shows it: a JPEG, square, on white. WhatsApp reads
 * JPEG and PNG, takes nothing over 600 KB, narrower than 300 pixels or wider than four to one; the
 * store's own pictures are WebP of any shape. Made when it is asked for: a crawler asks once per
 * link, and the last few are kept for the group where one link is opened by many.
 */
import { withSharp } from "../../services/image-engine.js";

export const SHARE_SIDE = 800;
const KEPT = 40;
const made = new Map<string, Buffer>();

export async function sharePicture(objectKey: string, read: () => Promise<Buffer>) {
  const ready = made.get(objectKey);
  if (ready) return ready;
  const source = await read();
  const picture = await withSharp((sharp) =>
    sharp(source)
      .rotate()
      .resize({ width: SHARE_SIDE, height: SHARE_SIDE, fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer()
  );
  made.set(objectKey, picture);
  if (made.size > KEPT) made.delete(made.keys().next().value!);
  return picture;
}
