/** ق-386 — one row of each list of the shopper's own, as the server sends it. */
import type { storefrontApi } from "./storefront-api";

type Api = typeof storefrontApi;
export type WishlistItem = Awaited<ReturnType<Api["wishlist"]>>["items"][number];
export type ReturnRequest = Awaited<ReturnType<Api["returns"]>>["requests"][number];
