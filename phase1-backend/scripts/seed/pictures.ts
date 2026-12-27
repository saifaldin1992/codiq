/** Drawn pictures for made-up products: the market shows no product without one (ق-542). */
import { addProductImages } from "../../src/services/product-images.service.js";
import { withSharp } from "../../src/services/image-engine.js";
import { prisma } from "../../src/db/prisma.js";
import type { StagingStore } from "./staging-stores.js";

const SIDE = 900;

/** A soft ground in the store's colour, and rings of it that differ between products. */
function drawing(hue: number, turn: number): string {
  const tone = (light: number) => `hsl(${(hue + turn * 14) % 360}, 55%, ${light}%)`;
  const ring = (radius: number, light: number) =>
    `<circle cx="${SIDE / 2}" cy="${SIDE / 2}" r="${radius}" fill="${tone(light)}"/>`;
  const angle = 30 + turn * 25;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}">
    <rect width="${SIDE}" height="${SIDE}" fill="${tone(93)}"/>${ring(300, 80)}${ring(205, 65)}
    <rect x="330" y="330" width="240" height="240" rx="${20 + turn * 18}" fill="${tone(42)}"
      transform="rotate(${angle} ${SIDE / 2} ${SIDE / 2})"/></svg>`;
}

/** One picture for each of the seed's products that has none; answers how many it drew. */
export async function drawPictures(storeId: string, seed: StagingStore): Promise<number> {
  const skus = seed.products.map((product) => product.sku);
  const products = await prisma.product.findMany({
    where: { storeId, sku: { in: skus }, deletedAt: null },
    orderBy: { sku: "asc" },
    select: { id: true, sku: true, _count: { select: { images: true } } },
  });
  let drawn = 0;
  for (const [turn, product] of products.entries()) {
    if (product._count.images > 0) continue;
    const buffer = await withSharp((sharp) =>
      sharp(Buffer.from(drawing(seed.hue, turn)))
        .png()
        .toBuffer()
    );
    const file = { buffer, mimetype: "image/png", size: buffer.length, originalname: product.sku };
    await addProductImages(storeId, product.id, [file as Express.Multer.File]);
    drawn += 1;
  }
  return drawn;
}
