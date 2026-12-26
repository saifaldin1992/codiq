/**
 * The till queue's IndexedDB layer (./till-queue.ts). Hand-rolled: the repo
 * carries no idb/dexie/localforage and a one-route queue does not earn it.
 */
const DB_VERSION = 1;

function requestPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("idb request failed"));
  });
}

export function openTillDb(slug: string): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB unavailable"));
      return;
    }
    const open = indexedDB.open(`codiq-till:${slug}`, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("queue"))
        db.createObjectStore("queue", { keyPath: "ticketId" });
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error("idb open failed"));
    open.onblocked = () => reject(new Error("idb open blocked"));
  });
}

export function idbPut(
  db: IDBDatabase,
  store: string,
  value: unknown,
  key?: string
): Promise<void> {
  const tx = db.transaction(store, "readwrite");
  const request =
    key === undefined ? tx.objectStore(store).put(value) : tx.objectStore(store).put(value, key);
  return requestPromise(request).then(() => undefined);
}

/**
 * MONEY writes resolve at transaction COMMIT, not request success: IndexedDB
 * can still abort after onsuccess (quota or I/O surfacing at commit), and a
 * sale reported saved on a write that never hit disk dies silently on the
 * next reload — the exact failure the hard red banner exists for. The kv
 * conveniences keep the cheaper request idiom.
 */
export function idbPutDurable(db: IDBDatabase, store: string, value: unknown): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("idb tx aborted"));
    tx.onerror = () => reject(tx.error ?? new Error("idb tx failed"));
  });
}

export function idbGet(db: IDBDatabase, store: string, key: string): Promise<unknown> {
  return requestPromise(db.transaction(store, "readonly").objectStore(store).get(key));
}

export function idbGetAll(db: IDBDatabase, store: string): Promise<unknown[]> {
  return requestPromise(db.transaction(store, "readonly").objectStore(store).getAll());
}

export function idbDelete(db: IDBDatabase, store: string, key: string): Promise<void> {
  return requestPromise(db.transaction(store, "readwrite").objectStore(store).delete(key)).then(
    () => undefined
  );
}

/** ق-520: asks the browser not to clear this device's sales when its storage fills up. */
export function keepStorage(): void {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return;
  navigator.storage.persist().catch(() => undefined);
}
