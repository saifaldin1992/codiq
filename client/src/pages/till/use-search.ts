/**
 * PG-6 (ق-74) — the scan box: the server's answer for the exact needle on the screen, or the same
 * search over the catalogue held here when the server cannot be asked.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { optional } from "@/lib/net";
// The ONE place a copy of `codiq_ar_normalize_v2` is unavoidable. `pnpm search:mirror` runs 76
// strings through this file and through the SQL function and fails on the first byte of
// difference, so the offline answer and the online answer fold «قميص» the same way. Never write a
// second normalizer.
import { normalizeArabicV2, SEARCH_MIN_NEEDLE_LENGTH } from "@shared/search/arabic-normalize";
import {
  type CatalogProduct,
  type CatalogVariant,
  matchesNeedle,
  SEARCH_DEBOUNCE_MS,
  sellableSlice,
} from "./shared";

type Hits = { needle: string; products: CatalogProduct[] };

function useServerHits(base: string, needle: string) {
  // The server's answer, tagged with the needle that produced it: a hit set is
  // only allowed to render for the exact needle on screen, so a landing
  // response can never re-filter a box the cashier has already retyped.
  const [remoteHits, setRemoteHits] = useState<Hits | null>(null);
  // The palette's stale-response ticket, NOT an AbortController: aborting a
  // request Chromium has already opened can surface as a console line, and this
  // page's tripwire is armed with an empty allowlist.
  const searchTicket = useRef(0);

  useEffect(() => {
    // Below the floor nothing is asked of the server — its schema would answer
    // 400, which is a console error on a screen that must not produce any.
    if (needle.length < SEARCH_MIN_NEEDLE_LENGTH) {
      searchTicket.current += 1;
      setRemoteHits(null);
      return;
    }
    const ticket = (searchTicket.current += 1);
    const timer = window.setTimeout(() => {
      void (async () => {
        // THE OFFLINE PATH is `null`, and deliberately silent. Dropping the hits
        // hands the grid back to the snapshot filter below; the cashier sees
        // products, not an error, and the sale he is halfway through lands in
        // the queue exactly as ق-142 designed it.
        const payload = await optional<{ products?: CatalogProduct[] }>(
          `${base}/pos/products?q=${encodeURIComponent(needle)}&limit=100`
        );
        if (ticket !== searchTicket.current) return;
        const products = payload?.products;
        setRemoteHits(Array.isArray(products) ? { needle, products } : null);
      })();
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [base, needle]);

  // A device change or a fresh catalog invalidates nothing about the needle, but
  // a NEW STORE does — the hits belong to the store they were fetched from.
  useEffect(() => {
    searchTicket.current += 1;
    setRemoteHits(null);
  }, [base]);
  return remoteHits;
}

export function useTillSearch(base: string, sellable: CatalogProduct[]) {
  const [search, setSearch] = useState("");
  const needle = search.trim();
  const foldedNeedle = normalizeArabicV2(search);
  const tooShort = needle.length > 0 && needle.length < SEARCH_MIN_NEEDLE_LENGTH;
  const remoteHits = useServerHits(base, needle);

  const remoteSellable = useMemo(() => sellableSlice(remoteHits?.products ?? []), [remoteHits]);
  /** The server answered for exactly this needle. Anything else falls back. */
  const serverAnswered = remoteHits !== null && remoteHits.needle === needle;

  const localFiltered = useMemo(() => {
    if (!foldedNeedle) return sellable;
    return sellable.filter((product) => matchesNeedle(product, foldedNeedle));
  }, [sellable, foldedNeedle]);

  const filtered = tooShort ? [] : serverAnswered ? remoteSellable : localFiltered;
  const searchSource = !needle ? "idle" : serverAnswered ? "server" : "local";

  /** Every variant whose SKU is exactly what was scanned. */
  function exactMatches() {
    if (!foldedNeedle) return [];
    const hits: { product: CatalogProduct; variant: CatalogVariant }[] = [];
    const seen = new Set<string>();
    // The SNAPSHOT first and unconditionally: it is the only pool a till with a
    // dead network has, and the scanner must resolve before any request could.
    // The server's hits are appended so a barcode whose product lives beyond
    // the cached 500 rows still scans — deduped by variant id, because a
    // product present in both pools must not read as two matches and refuse.
    for (const product of serverAnswered ? [...sellable, ...remoteSellable] : sellable) {
      for (const variant of product.variants) {
        if (seen.has(variant.id)) continue;
        seen.add(variant.id);
        if (normalizeArabicV2(variant.sku) === foldedNeedle) hits.push({ product, variant });
      }
    }
    return hits;
  }

  return { search, setSearch, needle, tooShort, filtered, searchSource, exactMatches };
}
