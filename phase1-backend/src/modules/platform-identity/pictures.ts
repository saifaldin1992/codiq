/**
 * P27-20 (ق-107, ق-508) — the logo and the icon the owner uploads himself: PNG of 512 px or more on
 * each side, or SVG, which stays sharp at any size and is preferred. The size is read from the
 * file's bytes, never from what the client says. The object key carries a version: a fixed key
 * would leave browsers and mail programs showing the old picture until their caches expired.
 */
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { client, s3Config } from "../../services/storage/bucket.js";
import { HttpError } from "../../auth/auth.errors.js";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MIN_RASTER_EDGE = 512;

export interface StoredPicture {
  objectKey: string;
  contentType: string;
  version: string;
  width: number | null;
  height: number | null;
  byteSize: number;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * PNG width and height, read from the IHDR chunk the format puts first — bytes
 * 16..24 of any valid PNG. Read from the BYTES, never from what the client says.
 */
function pngDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_MAGIC)) return null;
  if (buffer.subarray(12, 16).toString("ascii") !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/** An SVG has no pixels to be soft, so it passes the size rule by nature. */
function looksLikeSvg(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  return head.startsWith("<?xml") ? head.includes("<svg") : head.startsWith("<svg");
}

function validatePicture(file: Express.Multer.File): {
  contentType: string;
  extension: string;
  width: number | null;
  height: number | null;
} {
  if (!file?.buffer?.length || file.size > MAX_LOGO_BYTES) {
    throw new HttpError(422, "INVALID_PLATFORM_LOGO", "ارفع ملف شعار حجمه 2 ميغابايت أو أقل.");
  }
  if (looksLikeSvg(file.buffer)) {
    // An SVG is script-bearing markup. This function does NOT make it safe — it
    // only records the type. Until 19-د the comment here claimed the object was
    // "served as a DOWNLOAD-typed object", and no code anywhere did that; the
    // route served it inline on the app's own origin, which is stored XSS.
    // The claim is now true, and it is true in ONE place you can go and read:
    // `GET /public/brand/logo/:objectKey` in ./routes.ts sends every
    // logo with `Content-Disposition: attachment`, a `default-src 'none'` CSP
    // and nosniff. Anything else that ever serves these bytes must do the same,
    // or rasterise them first.
    return { contentType: "image/svg+xml", extension: "svg", width: null, height: null };
  }
  const dimensions = pngDimensions(file.buffer);
  if (!dimensions) {
    throw new HttpError(
      422,
      "INVALID_PLATFORM_LOGO",
      "الشعار يجب أن يكون ملف PNG أو SVG. الصيغ الأخرى غير مقبولة."
    );
  }
  if (dimensions.width < MIN_RASTER_EDGE || dimensions.height < MIN_RASTER_EDGE) {
    throw new HttpError(
      422,
      "PLATFORM_LOGO_TOO_SMALL",
      `الشعار النقطي يجب أن يكون ${MIN_RASTER_EDGE}×${MIN_RASTER_EDGE} بكسل على الأقل — المرفوع ${dimensions.width}×${dimensions.height}. الأصغر يظهر باهتاً على الشاشات عالية الكثافة وفي الطباعة.`
    );
  }
  return {
    contentType: "image/png",
    extension: "png",
    width: dimensions.width,
    height: dimensions.height,
  };
}

/** Checks the file and keeps it; it shows only once a published version points at it. */
export async function storePicture(
  kind: "logo" | "icon",
  file: Express.Multer.File,
  now: Date
): Promise<StoredPicture> {
  const detected = validatePicture(file);
  if (kind === "icon" && detected.width !== detected.height)
    throw new HttpError(422, "PLATFORM_ICON_NOT_SQUARE", "الأيقونة يجب أن تكون مربّعة.");
  const config = s3Config();
  const version = now.valueOf().toString(36);
  const objectKey = `platform/${kind}-${version}.${detected.extension}`;
  await client(config).send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
      Body: file.buffer,
      ContentType: detected.contentType,
      ContentLength: file.size,
    })
  );
  const { contentType, width, height } = detected;
  return { objectKey, contentType, version, width, height, byteSize: file.size };
}

export async function pictureBytes(picture: StoredPicture) {
  const config = s3Config();
  const object = await client(config).send(
    new GetObjectCommand({ Bucket: config.bucket, Key: picture.objectKey })
  );
  if (!object.Body || !("transformToByteArray" in object.Body)) {
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "تعذّرت قراءة الشعار.");
  }
  return { body: await object.Body.transformToByteArray(), contentType: picture.contentType };
}

export const pictureLimits = { maxBytes: MAX_LOGO_BYTES };
