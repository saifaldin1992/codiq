/**
 * ق-520 — a scanned code: the product held on this device, else the server's answer for the whole
 * code, else said out loud. The box is empty at once, so the next scan never lands on this one.
 */
import { useEffect, useRef, useState } from "react";
import { optional } from "@/lib/net";
import { buzz } from "./buzz";
import { type CatalogProduct, type CatalogVariant, sellableSlice } from "./shared";

type Hit = { product: CatalogProduct; variant: CatalogVariant };
type Missing = { code: string; asked: boolean };
const ANSWER_MS = 5000;

/** Null when the server did not answer. */
async function askServer(base: string, code: string): Promise<Hit[] | null> {
  const reply = await optional<{ products: CatalogProduct[] }>(
    `${base}/pos/scan?code=${encodeURIComponent(code)}`,
    { signal: AbortSignal.timeout(ANSWER_MS) }
  );
  if (!reply) return null;
  return sellableSlice(reply.products).flatMap((product) =>
    product.variants.map((variant) => ({ product, variant }))
  );
}

type Needs = {
  base: string;
  search: string;
  setSearch: (text: string) => void;
  exactMatches: () => Hit[];
  /** The products on the screen for what was typed. */
  listed: number;
  addLine: (product: CatalogProduct, variant: CatalogVariant) => void;
  selectScan: () => void;
};

export function useTillScan(needs: Needs) {
  const { base, search, setSearch, exactMatches, listed, addLine, selectScan } = needs;
  const [missing, setMissing] = useState<Missing | null>(null);
  const [asking, setAsking] = useState(0);
  // What is in the box now, for an answer that lands later.
  const boxRef = useRef(search);
  useEffect(() => {
    boxRef.current = search;
  }, [search]);

  async function ask(code: string, isName: boolean) {
    setAsking((count) => count + 1);
    const hits = await askServer(base, code);
    setAsking((count) => count - 1);
    if (hits?.length) {
      for (const hit of hits.slice(0, 1)) addLine(hit.product, hit.variant);
      if (boxRef.current.trim() === code) setSearch("");
      return;
    }
    if (isName) return;
    setMissing({ code, asked: hits !== null });
    buzz();
  }

  function scanned() {
    const code = search.trim();
    if (!code) return;
    const hits = exactMatches();
    setMissing(null);
    if (hits.length === 1) {
      addLine(hits[0]!.product, hits[0]!.variant);
      return setSearch("");
    }
    // A name, typed: its products stay to pick from, and the next scan replaces it.
    if (listed > 0) selectScan();
    else setSearch("");
    if (hits.length === 0) void ask(code, listed > 0);
  }

  return { scanned, missing, asking: asking > 0 };
}
