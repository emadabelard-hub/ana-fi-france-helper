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

async function readSelection(): Promise<StoredProjectAnalysisDocument[]> {
  const database = await openDatabase();
  if (!database) return [];
  try {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const value = await requestResult(transaction.objectStore(STORE_NAME).get(SELECTION_KEY));
    return Array.isArray(value) ? value as StoredProjectAnalysisDocument[] : [];
  } finally {
    database.close();
  }
}

async function writeSelection(documents: StoredProjectAnalysisDocument[]): Promise<void> {
  const database = await openDatabase();
  if (!database) return;
  try {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    await requestResult(store.put(documents, SELECTION_KEY));
  } finally {
    database.close();
  }
}

/** Restaure les vrais fichiers, pas seulement leurs noms, après un rechargement mobile. */
export async function loadProjectAnalysisSelection(): Promise<StoredProjectAnalysisDocument[]> {
  await writeQueue.catch(() => undefined);
  return readSelection();
}

/** Les écritures sont ordonnées pour qu'un retrait rapide ne ressuscite pas un fichier. */
export function saveProjectAnalysisSelection(
  documents: readonly StoredProjectAnalysisDocument[],
): Promise<void> {
  const snapshot = documents.map(document => ({ ...document }));
  writeQueue = writeQueue.catch(() => undefined).then(() => writeSelection(snapshot));
  return writeQueue;
}

export function clearProjectAnalysisSelection(): Promise<void> {
  return saveProjectAnalysisSelection([]);
}
