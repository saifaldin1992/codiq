/**
 * ق-142 — what the till sells: the catalogue from the server, or, with no connection, the copy
 * kept on this device after the last successful load.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { type SoldLine, stockAfter } from "./sale";
import { api, type CatalogProduct, sellableSlice, type TillQueue } from "./shared";

/** 5 pages × 100 covers every plan tier today; the till filters in memory. */
async function wholeCatalog(base: string) {
  const all: CatalogProduct[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 5; page += 1) {
    const after: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
    const url = `${base}/catalog/products?limit=100${after}`;
    const data: { products: CatalogProduct[]; nextCursor: string | null } = await api(url);
    all.push(...data.products);
    cursor = data.nextCursor;
    if (!cursor) break;
  }
  return all;
}

type Read =
  | { products: CatalogProduct[]; at: number; fromSnapshot: boolean; error?: undefined }
  | { error: string };

/** The server's catalogue, else the snapshot, else why neither. */
async function readCatalog(base: string, queue: TillQueue): Promise<Read> {
  try {
    const active = (await wholeCatalog(base)).filter((product) => product.isActive);
    // Persisted after EVERY successful load — the snapshot is what a till
    // that boots offline sells from (capped by the 5×100 loader above).
    void queue.saveCatalog(active);
    return { products: active, at: Date.now(), fromSnapshot: false };
  } catch (error) {
    const snapshot = await queue.loadCatalog<CatalogProduct>();
    if (snapshot)
      return { products: snapshot.products, at: snapshot.fetchedAt, fromSnapshot: true };
    return { error: error instanceof Error ? error.message : "تعذر تحميل المنتجات." };
  }
}

export function useTillCatalog(base: string, queue: TillQueue) {
  const [products, setProducts] = useState<CatalogProduct[] | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReload, setCatalogReload] = useState(0);
  const [catalogAt, setCatalogAt] = useState<number | null>(null);
  const [catalogFromSnapshot, setCatalogFromSnapshot] = useState(false);
  const reloadCatalog = () => setCatalogReload((n) => n + 1);
  const snapshotRef = useRef(false);
  useEffect(() => {
    snapshotRef.current = catalogFromSnapshot;
  }, [catalogFromSnapshot]);
  // «Online again» is the moment a snapshot catalogue is swapped for a fresh one.
  useEffect(() => {
    const onOnline = () => {
      if (snapshotRef.current) setCatalogReload((n) => n + 1);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setCatalogError(null);
    setProducts(null);
    void readCatalog(base, queue).then((read) => {
      if (cancelled) return;
      if (read.error !== undefined) return setCatalogError(read.error);
      setProducts(read.products);
      setCatalogAt(read.at);
      setCatalogFromSnapshot(read.fromSnapshot);
    });
    return () => {
      cancelled = true;
    };
  }, [base, catalogReload, queue]);

  // isActive=false VARIANTS are hidden too: deactivation is the merchant's
  // explicit «لا يُباع», unlike out-of-stock which stays sellable.
  const sellable = useMemo(() => sellableSlice(products ?? []), [products]);

  // The stock numbers follow the sale optimistically (the grid must not advertise units this very
  // sale took off the shelf), mirrored into the IDB snapshot so consecutive offline sales see
  // declining numbers.
  function takeSold(soldLines: SoldLine[]) {
    setProducts((prev) => (prev ? stockAfter(prev, soldLines) : prev));
    void queue.mirrorStockSold(soldLines);
  }

  const kept = { catalogAt, catalogFromSnapshot };
  return { products, sellable, catalogError, reloadCatalog, takeSold, ...kept };
}
