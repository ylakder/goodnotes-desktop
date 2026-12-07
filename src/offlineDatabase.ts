/**
 * IndexedDB is Goodnotes' durable offline database. Existing synchronous
 * localStorage calls are served by a compatibility cache, while every change
 * is committed to IndexedDB and can be flushed before the Electron window exits.
 */
const DB_NAME = "goodnotes-pdf-db";
const DB_VERSION = 3;
const APP_DATA_STORE = "app-data";
const MIGRATION_MARKER = "__goodnotes_legacy_localstorage_migrated_v1__";

type PendingWrite = { run: () => Promise<void>; promise: Promise<void> | null };
let pendingWrites: PendingWrite[] = [];

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("pdfs")) db.createObjectStore("pdfs");
      if (!db.objectStoreNames.contains("cover-images")) db.createObjectStore("cover-images");
      if (!db.objectStoreNames.contains(APP_DATA_STORE)) db.createObjectStore(APP_DATA_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open Goodnotes offline database"));
    request.onblocked = () => reject(new Error("Goodnotes offline database upgrade is blocked by another open window"));
  });
}

function readAll(db: IDBDatabase): Promise<Record<string, string>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_DATA_STORE, "readonly");
    const values: Record<string, string> = {};
    const request = tx.objectStore(APP_DATA_STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (typeof cursor.key === "string" && typeof cursor.value === "string") {
        values[cursor.key] = cursor.value;
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve(values);
    tx.onerror = () => reject(tx.error ?? new Error("Could not read offline app data"));
    tx.onabort = () => reject(tx.error ?? new Error("Reading offline app data was aborted"));
  });
}

function startPendingWrite(entry: PendingWrite): Promise<void> {
  const pending = entry.run();
  entry.promise = pending;
  void pending.then(
    () => {
      pendingWrites = pendingWrites.filter((item) => item !== entry);
    },
    () => {
      // Keep failed writes queued so the next close attempt can retry them.
      entry.promise = null;
    },
  );
  return pending;
}

function enqueueWrite(operation: () => Promise<void>): void {
  const entry: PendingWrite = { run: operation, promise: null };
  pendingWrites.push(entry);
  void startPendingWrite(entry).catch(() => undefined);
}

function write(db: IDBDatabase, key: string, value: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_DATA_STORE, "readwrite");
    tx.objectStore(APP_DATA_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Could not save offline data (${key})`));
    tx.onabort = () => reject(tx.error ?? new Error(`Saving offline data (${key}) was aborted`));
  });
}

function remove(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_DATA_STORE, "readwrite");
    tx.objectStore(APP_DATA_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error(`Could not remove offline data (${key})`));
    tx.onabort = () => reject(tx.error ?? new Error(`Removing offline data (${key}) was aborted`));
  });
}

function clearStore(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(APP_DATA_STORE, "readwrite");
    tx.objectStore(APP_DATA_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not clear offline app data"));
    tx.onabort = () => reject(tx.error ?? new Error("Clearing offline app data was aborted"));
  });
}

/** Wait until all queued localStorage-compatible writes are committed. */
export async function flushOfflineDatabase(): Promise<void> {
  while (pendingWrites.length > 0) {
    const current = [...pendingWrites];
    await Promise.all(current.map((entry) => entry.promise ?? startPendingWrite(entry)));
  }
}

/** Migrate legacy browser data once, then expose an IndexedDB-backed cache. */
export async function initializeOfflineDatabase(): Promise<void> {
  if (typeof indexedDB === "undefined" || typeof window === "undefined") {
    throw new Error("This version of Goodnotes requires IndexedDB support.");
  }

  const db = await openDatabase();
  const nativeStorage = window.localStorage;
  const saved = await readAll(db);
  const cache = new Map<string, string>();

  for (const [key, value] of Object.entries(saved)) {
    if (key !== MIGRATION_MARKER && !(key.startsWith("sb-") && key.endsWith("-auth-token"))) {
      cache.set(key, value);
    }
  }

  const obsoleteAuthKeys: string[] = [];
  const legacy: Record<string, string> = {};
  for (let index = 0; index < nativeStorage.length; index += 1) {
    const key = nativeStorage.key(index);
    if (!key) continue;
    if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
      obsoleteAuthKeys.push(key);
      continue;
    }
    const value = nativeStorage.getItem(key);
    if (value !== null) legacy[key] = value;
  }

  // Crucial: the old localStorage snapshot must never overwrite newer IndexedDB
  // values on later launches. Prefer an existing database value, import only
  // missing keys, and commit the migration marker in the same transaction.
  if (saved[MIGRATION_MARKER] !== "complete") {
    const tx = db.transaction(APP_DATA_STORE, "readwrite");
    const store = tx.objectStore(APP_DATA_STORE);
    for (const [key, value] of Object.entries(legacy)) {
      if (!Object.prototype.hasOwnProperty.call(saved, key)) {
        store.put(value, key);
        cache.set(key, value);
      }
    }
    store.put("complete", MIGRATION_MARKER);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not complete the legacy data migration"));
      tx.onabort = () => reject(tx.error ?? new Error("Legacy data migration was aborted"));
    });
  }

  obsoleteAuthKeys.forEach((key) => nativeStorage.removeItem(key));

  // Remove any obsolete authentication keys that were left in the IndexedDB
  // app-data store by an earlier cloud-enabled build.
  for (const key of Object.keys(saved)) {
    if (key.startsWith("sb-") && key.endsWith("-auth-token")) {
      await remove(db, key);
    }
  }

  const shim: Storage = {
    get length() { return cache.size; },
    clear() {
      cache.clear();
      enqueueWrite(() => clearStore(db));
    },
    getItem(key: string) {
      const normalizedKey = String(key);
      return cache.has(normalizedKey) ? cache.get(normalizedKey)! : null;
    },
    key(index: number) {
      if (!Number.isInteger(index) || index < 0) return null;
      return Array.from(cache.keys())[index] ?? null;
    },
    removeItem(key: string) {
      const normalizedKey = String(key);
      cache.delete(normalizedKey);
      enqueueWrite(() => remove(db, normalizedKey));
    },
    setItem(key: string, value: string) {
      const normalizedKey = String(key);
      const normalizedValue = String(value);
      cache.set(normalizedKey, normalizedValue);
      enqueueWrite(() => write(db, normalizedKey, normalizedValue));
    },
  };

  try {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      enumerable: true,
      value: shim,
    });
  } catch (error) {
    db.close();
    throw new Error(`Could not activate the local database storage adapter: ${String(error)}`);
  }

  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch (error) {
    console.warn("Persistent storage permission was not granted:", error);
  }
}
