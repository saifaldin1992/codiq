/**
 * Marketplace M10 — what the reel feed shows and how it narrows (no store data is read here
 * directly: the reel rows come from `reels.service.ts`).
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { listMarketProducts } from "../market-catalog/products.service.js";
import type { MarketProductQuery } from "../market-catalog/schema.js";

export const VISIBLE = {
  status: "approved" as const,
  store: {
    marketStatus: "listed" as const,
    isActive: true as const,
    status: { notIn: ["suspended", "closed"] },
  },
};

const videoUrl = (id: string) => `/api/market/reels/${id}/video`;
const posterUrl = (id: string, key: string | null) =>
  key ? `/api/market/reels/${id}/poster` : null;

type ReelRow = Prisma.MarketReelGetPayload<{
  include: { store: { select: { slug: true; name: true; logoObjectKey: true } } };
}>;

export async function present(rows: ReelRow[], shopperId: string | null) {
  const productIds = rows.map((row) => row.productId).filter((id): id is string => Boolean(id));
  const [cards, liked] = await Promise.all([
    productIds.length
      ? listMarketProducts({
          ids: Array.from(new Set(productIds)).slice(0, 24),
          limit: 24,
          period: "month",
        } as MarketProductQuery).then((page) => page.products)
      : Promise.resolve([]),
    shopperId && rows.length
      ? prisma.marketReelLike.findMany({
          where: { shopperId, reelId: { in: rows.map((row) => row.id) } },
          select: { reelId: true },
        })
      : Promise.resolve([]),
  ]);
  const cardById = new Map(cards.map((card) => [card.id, card]));
  const likedSet = new Set(liked.map((row) => row.reelId));
  return rows.map((row) => ({
    id: row.id,
    caption: row.caption,
    videoUrl: videoUrl(row.id),
    posterUrl: posterUrl(row.id, row.posterObjectKey),
    store: {
      slug: row.store.slug,
      name: row.store.name,
      logoUrl: row.store.logoObjectKey
        ? `/api/store/${encodeURIComponent(row.store.slug)}/logo`
        : null,
    },
    product: row.productId ? (cardById.get(row.productId) ?? null) : null,
    views: row.viewCount,
    likes: row.likeCount,
    liked: likedSet.has(row.id),
    publishedAt: row.publishedAt,
  }));
}

export interface FeedInput {
  storeSlug?: string;
  productId?: string;
  sort?: "new" | "views";
  discount?: "any" | "30" | "50";
  rating?: "3" | "excellent";
  q?: string;
  cursor?: unknown;
  limit?: unknown;
}

/** Narrowing shared by the feed and the top list: a store, a product, words. */
export function feedWhere(input: FeedInput): Prisma.MarketReelWhereInput {
  const contains = input.q ? { contains: input.q, mode: "insensitive" as const } : null;
  return {
    ...VISIBLE,
    ...(input.storeSlug ? { store: { ...VISIBLE.store, slug: input.storeSlug } } : {}),
    ...(input.productId ? { productId: input.productId } : {}),
    ...(contains
      ? {
          OR: [
            { caption: contains },
            { product: { name: contains } },
            { store: { ...VISIBLE.store, name: contains } },
          ],
        }
      : {}),
  };
}
