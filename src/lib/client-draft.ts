export const PPDB_DRAFT_STORAGE_KEY = "psb_ppdb_draft_v1";
export const PPDB_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const PPDB_IDB_NAME = "psb_ppdb_draft_db";
const PPDB_IDB_STORE = "files";

export type SettledReceiptStatus = "idle" | "matched" | "review" | "pending";

export interface PrestasiItem {
  namaPrestasi: string;
  tahun: string;
}

export interface PPDBDraftReceiptCheck {
  status: SettledReceiptStatus;
  message: string | null;
  bank?: string | null;
  nominal?: string | null;
}

export interface PPDBDraftPayload {
  step: number;
  formData: Record<string, string | boolean>;
  hobi?: string[];
  prestasi?: PrestasiItem[];
  receiptCheck?: PPDBDraftReceiptCheck;
  savedAt: number;
}

interface StoredDraftFileRecord {
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

function openDraftDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(PPDB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PPDB_IDB_STORE)) {
          db.createObjectStore(PPDB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function savePPDBDraft(payload: Omit<PPDBDraftPayload, "savedAt">): void {
  if (typeof window === "undefined") return;
  try {
    const fullPayload: PPDBDraftPayload = {
      ...payload,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(PPDB_DRAFT_STORAGE_KEY, JSON.stringify(fullPayload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadPPDBDraft(): PPDBDraftPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PPDB_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PPDBDraftPayload;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.step !== "number" ||
      !parsed.formData ||
      typeof parsed.formData !== "object" ||
      typeof parsed.savedAt !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > PPDB_DRAFT_TTL_MS) {
      void clearPPDBDraft();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function savePPDBDraftFile(field: string, file: File | null): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PPDB_IDB_STORE, "readwrite");
      const store = tx.objectStore(PPDB_IDB_STORE);
      if (!file) {
        store.delete(field);
      } else {
        const record: StoredDraftFileRecord = {
          name: file.name,
          type: file.type,
          lastModified: file.lastModified,
          blob: file,
        };
        store.put(record, field);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadPPDBDraftFiles(): Promise<Record<string, File | null>> {
  const empty: Record<string, File | null> = {};
  const db = await openDraftDb();
  if (!db) return empty;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PPDB_IDB_STORE, "readonly");
      const store = tx.objectStore(PPDB_IDB_STORE);
      const keysReq = store.getAllKeys();
      const valsReq = store.getAll();

      tx.oncomplete = () => {
        const result: Record<string, File | null> = {};
        const keys = keysReq.result || [];
        const vals = valsReq.result || [];
        for (let i = 0; i < keys.length; i++) {
          const key = String(keys[i]);
          const rec = vals[i] as StoredDraftFileRecord | undefined;
          if (rec && rec.blob) {
            try {
              result[key] = new File([rec.blob], rec.name || `${key}.jpg`, {
                type: rec.type || "image/jpeg",
                lastModified: rec.lastModified || Date.now(),
              });
            } catch {
              // Skip unreadable file entry
            }
          }
        }
        db.close();
        resolve(result);
      };
      tx.onerror = () => {
        db.close();
        resolve(empty);
      };
      tx.onabort = () => {
        db.close();
        resolve(empty);
      };
    } catch {
      db.close();
      resolve(empty);
    }
  });
}

export async function clearPPDBDraft(): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(PPDB_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore private browsing errors
    }
  }
  const db = await openDraftDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PPDB_IDB_STORE, "readwrite");
      tx.objectStore(PPDB_IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

