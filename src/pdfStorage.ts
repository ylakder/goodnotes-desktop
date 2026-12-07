// PDF bytes and optional cover images are stored locally in IndexedDB.
const DB_NAME = "goodnotes-pdf-db";
const STORE_NAME = "pdfs";
const COVER_STORE_NAME = "cover-images";
const DB_VERSION = 3;

type GoodnotesPdfBridge = Window & {
  goodnotes?: {
    readPdfFromPath?: (path: string) => Promise<Uint8Array | ArrayBuffer | null>;
  };
};

function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      if (!db.objectStoreNames.contains(COVER_STORE_NAME)) db.createObjectStore(COVER_STORE_NAME);
      if (!db.objectStoreNames.contains("app-data")) db.createObjectStore("app-data");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open PDF database"));
  });
}

export async function savePdfBytes(notebookId: number, bytes: Uint8Array): Promise<void> {
  const db = await openPdfDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(bytes, String(notebookId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save PDF bytes"));
    tx.onabort = () => reject(tx.error ?? new Error("Saving PDF bytes was aborted"));
  }).finally(() => db.close());
}

export async function loadPdfBytes(notebookId: number, pdfPath?: string): Promise<Uint8Array | null> {
  // Prefer the Electron file path, but a missing file or a rejected bridge call
  // must never prevent the IndexedDB copy from being tried.
  if (pdfPath) {
    try {
      const bridge = (window as GoodnotesPdfBridge).goodnotes;
      if (bridge?.readPdfFromPath) {
        const diskBytes = await bridge.readPdfFromPath(pdfPath);
        if (diskBytes) {
          const bytes = diskBytes instanceof Uint8Array ? diskBytes : new Uint8Array(diskBytes);
          if (bytes.byteLength > 0) return bytes;
        }
      }
    } catch (error) {
      console.warn("Could not read PDF from its Electron path; trying IndexedDB:", error);
    }
  }

  try {
    const db = await openPdfDatabase();
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(String(notebookId));
      request.onsuccess = () => {
        const result: unknown = request.result;
        if (result instanceof Uint8Array) resolve(result);
        else if (result instanceof ArrayBuffer) resolve(new Uint8Array(result));
        else if (ArrayBuffer.isView(result)) {
          const view = result as ArrayBufferView;
          resolve(new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength)));
        } else resolve(null);
      };
      request.onerror = () => reject(request.error ?? new Error("Could not read PDF bytes"));
    }).finally(() => db.close());
  } catch (error) {
    console.error("Could not load PDF from IndexedDB:", error);
    return null;
  }
}

export async function saveCoverImage(notebookId: number, image: Blob): Promise<void> {
  const db = await openPdfDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(COVER_STORE_NAME, "readwrite");
    tx.objectStore(COVER_STORE_NAME).put(image, String(notebookId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save cover image"));
    tx.onabort = () => reject(tx.error ?? new Error("Saving cover image was aborted"));
  }).finally(() => db.close());
}

export async function loadCoverImage(notebookId: number): Promise<Blob | null> {
  const db = await openPdfDatabase();
  return new Promise<Blob | null>((resolve, reject) => {
    const tx = db.transaction(COVER_STORE_NAME, "readonly");
    const request = tx.objectStore(COVER_STORE_NAME).get(String(notebookId));
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
    request.onerror = () => reject(request.error ?? new Error("Could not load cover image"));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

export async function deleteCoverImage(notebookId: number): Promise<void> {
  try {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(COVER_STORE_NAME, "readwrite");
      tx.objectStore(COVER_STORE_NAME).delete(String(notebookId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not delete cover image"));
    }).finally(() => db.close());
  } catch (error) {
    console.error("Could not delete PDF cover image:", error);
  }
}

export async function deletePdfBytes(notebookId: number): Promise<void> {
  try {
    const db = await openPdfDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_NAME, COVER_STORE_NAME], "readwrite");
      tx.objectStore(STORE_NAME).delete(String(notebookId));
      tx.objectStore(COVER_STORE_NAME).delete(String(notebookId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Could not delete PDF data"));
    }).finally(() => db.close());
  } catch (error) {
    console.error("Could not delete PDF from IndexedDB:", error);
  }
}
