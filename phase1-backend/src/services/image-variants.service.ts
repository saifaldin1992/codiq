/**
 * ق-238 — THE MERCHANT UPLOADS A PHOTO; THE PLATFORM DECIDES ITS SIZE.
 *
 * Before this, whatever came out of a merchant's phone is exactly what every
 * shopper downloaded. Measured on the real projection (`storefront.service.ts`
 * serves one image per card, twenty-four cards to a catalog page) a 1.5 MB phone
 * photo makes a THIRTY-SIX MEGABYTE page. On Iraqi mobile data that store does
 * not open — the shopper sees nothing, reports nothing, and leaves. It is a
 * usability defect first and a bandwidth bill second.
 *
 * THREE SIZES, NOT ONE, because a thumbnail and a zoom are different pictures:
 *
 *   thumb  200px   the cart line, the order row, the dashboard list
 *   card   800px   the catalog grid — the byte that matters, served by default
 *   full  1600px   the product page and its zoom
 *
 * WEBP FOR ALL THREE. Every browser the storefront supports has read it for
 * years, and it is ~30% smaller than JPEG at the same quality. The upload still
 * accepts JPEG and PNG — what the merchant HAS is not what the shopper GETS.
 *
 * THE ORIGINAL IS NOT KEPT, and that is a decision rather than an oversight.
 * 1600px covers every storefront use including zoom; keeping a fourth copy would
 * double the storage the plan meter charges him for, to serve bytes nothing ever
 * requests. His own copy is still on his phone.
 *
 * TWO THINGS THAT LOOK LIKE DETAILS AND ARE NOT:
 *
 * `rotate()` with no argument applies the EXIF orientation flag BEFORE the
 * metadata is stripped. Phones record orientation rather than rotating pixels,
 * so without this every portrait photo a merchant takes arrives sideways — the
 * single most common image bug there is, and invisible on the developer's own
 * desktop screenshots.
 *
 * Metadata is dropped, which is a privacy fix the merchant does not know he
 * needs: a phone photo carries GPS coordinates, and the product image is a
 * PUBLIC object. Publishing a shop's — or a home's — exact location beside a
 * perfume bottle is not a thing to leave to chance.
 */
import type { Metadata, Sharp } from "sharp";
import { HttpError } from "../auth/auth.errors.js";
import { withSharp } from "./image-engine.js";

/**
 * Bumped only when the SET changes — never when a quality knob moves. Rows carry it so a reader
 * knows what exists.
 */
export const PRODUCT_IMAGE_VARIANT_SET = 1;

export const IMAGE_VARIANTS = {
  thumb: { width: 200, quality: 78 },
  card: { width: 800, quality: 82 },
  full: { width: 1600, quality: 82 },
} as const;

export type ImageVariantName = keyof typeof IMAGE_VARIANTS;

/** `full` is the object the stored key names; the other two hang off it by suffix. */
export const DEFAULT_SERVED_VARIANT: ImageVariantName = "card";

const VARIANT_NAMES = Object.keys(IMAGE_VARIANTS) as ImageVariantName[];

export function isVariantName(value: unknown): value is ImageVariantName {
  return typeof value === "string" && (VARIANT_NAMES as readonly string[]).includes(value);
}

/**
 * `…/{uuid}.webp` is `full`; `…/{uuid}-card.webp` and `…/{uuid}-thumb.webp` are
 * the others. Derived rather than stored: three columns that can disagree with
 * the bucket are three ways to serve a 404, and the suffix cannot drift.
 */
export function variantObjectKey(fullObjectKey: string, variant: ImageVariantName): string {
  if (variant === "full") return fullObjectKey;
  const dot = fullObjectKey.lastIndexOf(".");
  if (dot === -1) return `${fullObjectKey}-${variant}`;
  return `${fullObjectKey.slice(0, dot)}-${variant}${fullObjectKey.slice(dot)}`;
}

interface RenderedVariant {
  variant: ImageVariantName;
  body: Buffer;
  contentType: "image/webp";
  byteSize: number;
}

export interface RenderedImageSet {
  variants: RenderedVariant[];
  /** Of `full` — carried on the row so the client can reserve the box and not reflow the grid. */
  width: number;
  height: number;
  /** What the plan meter charges: everything actually written to the bucket. */
  totalBytes: number;
}

/**
 * Never enlarges. A merchant who uploads a 300px picture gets 300px in all three
 * slots rather than a blurred 1600 — upscaling invents detail and costs bytes to
 * do it, and the honest answer to a small source is a small picture.
 */
/**
 * THE PIXEL CEILING — what a byte limit cannot see. A 15 MB upload can declare a
 * canvas far larger than its bytes (a flat PNG compresses 20,000² to almost
 * nothing), and decoding costs width × height × 4 bytes, three times over, with
 * eight files per request; sharp's own 268 MP default still lets one image take
 * about a gigabyte. 100 MP covers every phone camera on sale and caps one decode
 * near 400 MB; the dimensions come from the HEADER, refused before any inflate.
 */
export const MAX_INPUT_PIXELS = 100_000_000;
const SHARP_INPUT = { failOn: "error", limitInputPixels: MAX_INPUT_PIXELS } as const;

/** What the header says, upright: refused here, before any pixel is inflated. */
async function measured(image: Sharp) {
  let meta: Metadata;
  try {
    meta = await image.metadata();
  } catch {
    // The magic-byte check upstream already said this is a JPEG/PNG/WebP, so a
    // decode failure here means the bytes past that header are not an image —
    // truncated, or a payload wearing an image's first four bytes.
    throw new HttpError(422, "INVALID_PRODUCT_IMAGE", "تعذّرت قراءة الصورة. جرّب صورةً أخرى.");
  }
  // After `rotate()` the reported metadata is still the ON-DISK orientation, so a
  // portrait photo reports landscape here. Swap when the EXIF flag says the
  // picture is turned a quarter — otherwise the stored width/height lie and the
  // grid reserves the wrong box.
  const turned = typeof meta.orientation === "number" && meta.orientation >= 5;
  const width = (turned ? meta.height : meta.width) ?? 0;
  const height = (turned ? meta.width : meta.height) ?? 0;
  if (width <= 0 || height <= 0) {
    throw new HttpError(
      422,
      "INVALID_PRODUCT_IMAGE",
      "تعذّرت قراءة أبعاد الصورة. جرّب صورةً أخرى."
    );
  }
  if (width * height > MAX_INPUT_PIXELS) {
    throw new HttpError(
      422,
      "INVALID_PRODUCT_IMAGE",
      "أبعاد الصورة أكبر من المسموح (١٠٠ ميغابكسل). صغّرها ثم أعد رفعها."
    );
  }
  return { width, height };
}

/** `source`: the bytes, or the path of the uploaded file — read from the disk, never held whole. */
export function renderProductImageVariants(source: Buffer | string): Promise<RenderedImageSet> {
  return withSharp(async (sharp) => {
    const open = () => sharp(source, SHARP_INPUT).rotate();
    const { width, height } = await measured(open());
    // THE DECODE FAILS HERE, NOT ABOVE — and that cost a 500 before it was found.
    //
    // `metadata()` reads the HEADER. A file whose IHDR is perfect and whose pixel
    // data is corrupt sails past it and dies in `toBuffer`, where libpng actually
    // inflates the bytes: a truncated upload over a dropped mobile connection, the
    // commonest failure there is here, must be a 422 and not an INTERNAL_ERROR.
    //
    // ق-428: the source is decoded ONCE, to the largest size; the two smaller ones are made from
    // those pixels.
    const variants: RenderedVariant[] = [];
    try {
      const { data, info } = await open()
        .resize({ width: IMAGE_VARIANTS.full.width, withoutEnlargement: true })
        .raw()
        .toBuffer({ resolveWithObject: true });
      const raw = { width: info.width, height: info.height, channels: info.channels };
      for (const variant of VARIANT_NAMES) {
        const spec = IMAGE_VARIANTS[variant];
        const body = await sharp(data, { raw })
          .resize({ width: spec.width, withoutEnlargement: true })
          .webp({ quality: spec.quality })
          .toBuffer();
        variants.push({ variant, body, contentType: "image/webp", byteSize: body.byteLength });
      }
    } catch {
      throw new HttpError(
        422,
        "INVALID_PRODUCT_IMAGE",
        "تعذّرت قراءة الصورة — قد يكون الملفّ ناقصاً. أعد رفعها."
      );
    }
    const fullWidth = Math.min(width, IMAGE_VARIANTS.full.width);
    return {
      variants,
      width: fullWidth,
      height: Math.max(1, Math.round(height * (fullWidth / width))),
      totalBytes: variants.reduce((sum, rendered) => sum + rendered.byteSize, 0),
    };
  });
}

/**
 * Review batch 3, م-٤ — a store's own images (banner, logo, cover) and the market's (banner,
 * avatar, ticket photo, reel poster) are public, and were stored byte for byte: a phone photo's
 * EXIF — its GPS among it — went out with them. Re-encoded in the same format, upright, with
 * no metadata (sharp writes none unless asked), as the product variants already are.
 */
export function stripImageMetadata(source: Buffer | string, contentType: string): Promise<Buffer> {
  return withSharp(async (sharp) => {
    const image = sharp(source, { failOn: "error" }).rotate();
    try {
      if (contentType === "image/jpeg")
        return await image.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
      if (contentType === "image/png") return await image.png().toBuffer();
      return await image.webp({ quality: 90 }).toBuffer();
    } catch {
      // Right magic bytes, broken body: the shopper's mistake (422), not the server's (500).
      throw new HttpError(422, "INVALID_IMAGE", "تعذّرت قراءة الصورة. جرّب صورةً أخرى.");
    }
  });
}

/** ق-535 — one picture as a card shows it: upright, no wider than the card, no metadata. */
export function cardPicture(source: Buffer | string): Promise<Buffer> {
  const { width, quality } = IMAGE_VARIANTS.card;
  return withSharp(async (sharp) => {
    const image = sharp(source, SHARP_INPUT).rotate();
    try {
      return await image.resize({ width, withoutEnlargement: true }).webp({ quality }).toBuffer();
    } catch {
      throw new HttpError(422, "INVALID_IMAGE", "تعذّرت قراءة الصورة. جرّب صورةً أخرى.");
    }
  });
}
