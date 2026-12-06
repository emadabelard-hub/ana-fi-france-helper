export type ProjectAnalysisDocumentKind = 'pdf' | 'docx' | 'jpeg' | 'png';

export interface StoredProjectAnalysisDocument {
  id: string;
  file: File;
  kind: ProjectAnalysisDocumentKind;
}

const DATABASE_NAME = 'anafypro_project_analysis_selection';
const STORE_NAME = 'selections';
const SELECTION_KEY = 'project_docs_facts';

let writeQueue: Promise<void> = Promise.resolve();

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Stockage local des documents bloqué.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

interface PersistedDocument {
  id: string;
  kind: ProjectAnalysisDocumentKind;
  name: string;
  type: string;
  lastModified: number;
  bytes: ArrayBuffer;
}

// Cache des copies déjà lues : un fichier n'est lu qu'une fois même après plusieurs ajouts.
const bytesCache = new Map<string, ArrayBuffer>();

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('Écriture locale annulée.'));
  });
}

function toDocument(value: unknown): StoredProjectAnalysisDocument | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<PersistedDocument> & { file?: File };
  if (!v.id || !v.kind) return null;
  if (v.bytes instanceof ArrayBuffer && typeof v.name === 'string') {
    bytesCache.set(v.id, v.bytes);
    const file = new File([v.bytes], v.name, { type: v.type || '', lastModified: v.lastModified });
    return { id: v.id, kind: v.kind, file };
  }
  if (v.file instanceof Blob) return { id: v.id, kind: v.kind, file: v.file };
  return null;
}

async function readSelection(key: string = SELECTION_KEY): Promise<StoredProjectAnalysisDocument[]> {
  const database = await openDatabase();
  if (!database) return [];
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const value = await requestResult(transaction.objectStore(STORE_NAME).get(key));
    if (!Array.isArray(value)) return [];
    return value.map(toDocument).filter((d): d is StoredProjectAnalysisDocument => d !== null);
  } finally {
    database.close();
  }
}

/** Copie réelle des octets : une simple référence File peut devenir illisible après un rechargement Android. */
async function writeSelection(documents: StoredProjectAnalysisDocument[], key: string = SELECTION_KEY): Promise<void> {
  const persisted: PersistedDocument[] = [];
  for (const d of documents) {
    let bytes = bytesCache.get(d.id);
    if (!bytes) {
      bytes = await d.file.arrayBuffer();
      bytesCache.set(d.id, bytes);
    }
    persisted.push({ id: d.id, kind: d.kind, name: d.file.name, type: d.file.type, lastModified: d.file.lastModified, bytes });
  }
  const keep = new Set(documents.map(d => d.id));
  for (const id of bytesCache.keys()) if (!keep.has(id)) bytesCache.delete(id);
  const database = await openDatabase();
  if (!database) return;
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const done = transactionDone(transaction);
    transaction.objectStore(STORE_NAME).put(persisted, key);
    await done;
  } finally {
    database.close();
  }
}

/** Restaure les vrais fichiers, pas seulement leurs noms, après un rechargement mobile. */
export async function loadProjectAnalysisSelection(key: string = SELECTION_KEY): Promise<StoredProjectAnalysisDocument[]> {
  await writeQueue.catch(() => undefined);
  return readSelection(key);
}

/** Les écritures sont ordonnées pour qu'un retrait rapide ne ressuscite pas un fichier. */
export function saveProjectAnalysisSelection(
  documents: readonly StoredProjectAnalysisDocument[],
  key: string = SELECTION_KEY,
): Promise<void> {
  const snapshot = documents.map(document => ({ ...document }));
  writeQueue = writeQueue.catch(() => undefined).then(() => writeSelection(snapshot, key));
  return writeQueue;
}

export function clearProjectAnalysisSelection(key: string = SELECTION_KEY): Promise<void> {
  return saveProjectAnalysisSelection([], key);
}
