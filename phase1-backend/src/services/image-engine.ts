/**
 * The one door to sharp, the native library every picture goes through.
 *
 * ق-238 — LOADED AT FIRST USE, NOT AT BOOT. A deploy whose platform binary failed to install must
 * not lose the whole server with it: the merchant's door, every storefront, checkout. Loaded
 * here, that same deploy answers 503 where a picture is processed and sells normally everywhere
 * else. ق-428 makes this file the only one that loads it.
 *
 * ق-428 — AND ONE PICTURE AT A TIME. Decoding is width × height × 4 bytes; the server is small,
 * and the shopper's page is served from the same memory. `limitInputPixels` bounds one picture,
 * the turn bounds how many there are.
 */
import type { Sharp, SharpOptions } from "sharp";
import { HttpError } from "../auth/auth.errors.js";
import { logger } from "../logging/logger.js";
import { turns } from "./work/gate.js";

// Spelled out rather than `typeof import("sharp")`: that is the MODULE namespace, which is not
// callable, while the default export is.
type SharpFactory = ((input: Buffer | string, options?: SharpOptions) => Sharp) & {
  concurrency: (threads: number) => number;
  cache: (keep: boolean) => unknown;
};
let sharpFactory: SharpFactory | null = null;

async function loadSharp(): Promise<SharpFactory> {
  if (sharpFactory) return sharpFactory;
  try {
    const sharp = (await import("sharp")).default as unknown as SharpFactory;
    // One thread per picture, and nothing kept between two of them.
    sharp.concurrency(1);
    sharp.cache(false);
    sharpFactory = sharp;
    return sharp;
  } catch (error) {
    // 503, not 500: the request is fine — this deployment cannot process images at all, which is
    // an operator's problem and needs to be visible as one.
    logger.error("image.sharp_unavailable", { component: "image-engine", err: error });
    throw new HttpError(
      503,
      "IMAGE_PROCESSING_UNAVAILABLE",
      "تعذّرت معالجة الصور على الخادم حالياً. حاول بعد قليل."
    );
  }
}

const imageTurn = turns({
  atOnce: 1,
  waiting: 40,
  busy: "الخادم مشغول بصور كثيرة الآن. حاول بعد دقيقة.",
});

/** Runs `work` with sharp, in its turn. Never call it from inside another picture's turn. */
export async function withSharp<T>(work: (sharp: SharpFactory) => Promise<T>): Promise<T> {
  const sharp = await loadSharp();
  return imageTurn(() => work(sharp));
}
