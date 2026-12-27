import { randomUUID } from "node:crypto";

/** A pre-order's market fields as its screen sends them: its cap, and nothing else chosen. */
export const PREORDER_FIELDS = {
  marketCategoryId: null,
  compareAtPriceIqd: null,
  condition: "new",
  tags: [],
  specs: [],
  isPreorder: true,
  preorderReleaseOn: null,
  preorderShipsBy: null,
  preorderCap: 5,
  maxPerOrder: null,
};

/** `images:` for a product a test creates: the market shows none without a picture (ق-542). */
export const pictureIn = (storeId) => ({
  create: {
    storeId,
    objectKey: `test/${randomUUID()}.webp`,
    contentType: "image/webp",
    byteSize: 10,
  },
});
