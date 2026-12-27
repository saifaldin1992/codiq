/**
 * Object storage — validate. Split verbatim from
 * product-image-storage.service.ts (review batch 3, ت-٤);
 * product-image-storage.service.ts re-exports what it always exported.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { uploadHead } from "../work/files.js";
import {
  allowedContentTypes,
  MAX_IMAGE_BYTES,
  MAX_STORE_IMAGE_BYTES,
  MAX_PRESCRIPTION_BYTES,
} from "./bucket.js";

export function detectedImageType(
  buffer: Buffer
): { contentType: string; extension: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    return { contentType: "image/jpeg", extension: "jpg" };
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return { contentType: "image/png", extension: "png" };
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString() === "RIFF" &&
    buffer.subarray(8, 12).toString() === "WEBP"
  )
    return { contentType: "image/webp", extension: "webp" };
  return null;
}

/** What an iPhone's camera keeps unless told otherwise; hardly a browser but Safari opens it. */
function isHeic(file: Express.Multer.File): boolean {
  if (/^image\/hei[cf]/.test(file.mimetype) || /\.hei[cf]$/i.test(file.originalname)) return true;
  if (!file.buffer && !file.path) return false; // refused by its name, before a byte was read
  return /^ftyp(hei|hev|mif1|msf1)/.test(uploadHead(file).subarray(4, 12).toString("latin1"));
}

/** Why a file is no picture we take, said with what to do about it (ق-546). */
export function refusedPicture(code: string, file: Express.Multer.File, otherwise: string) {
  return new HttpError(422, code, isHeic(file) ? HEIC : otherwise);
}
const HEIC =
  "هذه صورة بنوع خاصّ بكاميرا الآيفون، ولا تفتح على كل الأجهزة. حوّلها إلى JPEG ثم أرفقها. " +
  "ولتُحفظ صورك الجديدة كذلك: الإعدادات، الكاميرا، التنسيقات، «الأكثر توافقاً».";

/**
 * The one check all three kinds share. The ceiling is a PARAMETER because the
 * three no longer agree on it (ق-238), and the message QUOTES that parameter —
 * the old text said «up to 5 MB» as a literal and would have started lying the
 * moment any of the three moved.
 */
function validateImageWithin(
  file: Express.Multer.File,
  maxBytes: number,
  code: string,
  label: string
) {
  if (!allowedContentTypes.has(file.mimetype) || file.size <= 0 || file.size > maxBytes) {
    throw refusedPicture(
      code,
      file,
      `${label} بصيغة JPEG أو PNG أو WebP، وبحجم ${Math.round(maxBytes / (1024 * 1024))} ميغابايت أو أصغر.`
    );
  }
  // THE MIME TYPE IS THE BROWSER'S CLAIM; THIS IS THE FILE'S OWN WORD.
  const detected = detectedImageType(uploadHead(file));
  if (!detected || detected.contentType !== file.mimetype) {
    throw refusedPicture(code, file, "الملفّ ليس صورة صالحة. اختر صورة JPEG أو PNG أو WebP.");
  }
  return detected;
}

export function validateProductImage(file: Express.Multer.File) {
  return validateImageWithin(file, MAX_IMAGE_BYTES, "INVALID_PRODUCT_IMAGE", "الصورة");
}

/** Banners and logos: stored as uploaded, so five megabytes is still a storage limit. */
export function validateStoreImage(file: Express.Multer.File) {
  return validateImageWithin(file, MAX_STORE_IMAGE_BYTES, "INVALID_PRODUCT_IMAGE", "الصورة");
}

// ---------- Phase 20B-1: prescription uploads ride the SAME S3 pipeline ----------
// Same bucket, same credentials, same magic-byte detection — only the key
// prefix (prescriptions/{storeId}/{orderId}/{uuid}) and the error code differ.
// These objects are strictly private: no public route ever serves them.

/**
 * ق-238 — THE ONE UPLOAD THAT IS NOT RE-ENCODED, AND KEEPS THE OLD CEILING.
 *
 * A prescription is a document, not a picture: a pharmacist reads a doctor's
 * handwriting off it, and every resize spends exactly the detail that decision
 * rests on. It is also private — no public route serves it — so none of the
 * bandwidth argument that drives the product variants applies here at all.
 * Five megabytes of original beats fifteen megabytes of anything else.
 */
export function validatePrescriptionImage(file: Express.Multer.File) {
  return validateImageWithin(
    file,
    MAX_PRESCRIPTION_BYTES,
    "INVALID_PRESCRIPTION_IMAGE",
    "صورة الوصفة"
  );
}

export const productImageConstraints = { maxBytes: MAX_IMAGE_BYTES, allowedContentTypes };

export const prescriptionImageConstraints = {
  maxBytes: MAX_PRESCRIPTION_BYTES,
  allowedContentTypes,
};

export const storeImageConstraints = { maxBytes: MAX_STORE_IMAGE_BYTES, allowedContentTypes };
