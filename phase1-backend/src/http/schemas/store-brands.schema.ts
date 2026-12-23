/**
 * Ideas study ك-3 — a store's brands. A name is 1–60 characters after trimming; a product is put
 * under one brand of its store, or `null` takes it out.
 */
import { z } from "zod";

/** The brand chips on the storefront and the select in the editor are short lists. */
export const STORE_BRANDS_MAX = 100;

export const storeBrandNameSchema = z.object({ name: z.string().trim().min(1).max(60) });

export const brandParamsSchema = z.object({ brandId: z.string().uuid() }).passthrough();

export const productBrandParamsSchema = z.object({ productId: z.string().uuid() }).passthrough();

export const productBrandSchema = z.object({ brandId: z.string().uuid().nullable() });
