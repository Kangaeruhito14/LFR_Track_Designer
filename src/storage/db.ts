/**
 * A thin layer over IndexedDB, the browser's own database.
 *
 * This folder is the only place that keeps user data. Nothing in it talks to a network: the data
 * stays in this browser, under this site's address, where other sites cannot read it.
 */
const NAME = 'trackforge';
/** Goes up when a store is added. `onupgradeneeded` below then brings older databases up to date. */
const VERSION = 2;

export type StoreName = 'tracks' | 'documents' | 'versions' | 'parts';

/** Thrown when the browser does not allow storage, for example in some private windows. */
export class StorageUnavailable extends Error {
  constructor(cause?: unknown) {
    // A tab that was opened before the site got a newer database cannot use that database.
    const old = cause instanceof Error && cause.name === 'VersionError';
    super(old ? 'TrackForge was updated in another tab. Load this page again to go on saving.' : 'This browser does not let the site store data.', { cause });
    this.name = 'StorageUnavailable';
  }
}

/** Thrown when the disk or the browser's quota is full. */
export class StorageFull extends Error {
  constructor(cause?: unknown) {
    super('There is no room left in the browser’s storage.', { cause });
    this.name = 'StorageFull';
  }
}

const translate = (e: unknown): unknown =>
  e instanceof Error && e.name === 'QuotaExceededError' ? new StorageFull(e) : e;

let opening: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(NAME, VERSION);
    } catch (e) {
      reject(new StorageUnavailable(e));
      return;
    }
    request.onupgradeneeded = ({ oldVersion }) => {
      const db = request.result;
      if (oldVersion < 1) {
        // The list of tracks is separate from the tracks, so showing the list never loads them all.
        db.createObjectStore('tracks', { keyPath: 'id' });
        db.createObjectStore('documents', { keyPath: 'id' });
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('trackId', 'trackId');
      }
      if (oldVersion < 2) db.createObjectStore('parts', { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const db = request.result;
      // A newer version of the site in another tab needs this connection out of the way.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      db.onclose = () => {
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(new StorageUnavailable(request.error));
    request.onblocked = () => reject(new StorageUnavailable(new Error('blocked by another tab')));
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

/** Turns one request into a promise. */
export const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(translate(request.error));
  });

/**
 * Runs `work` in one transaction: either all of it is stored, or none of it.
 * `work` may only wait for requests of this transaction, or the browser ends it early.
 */
export async function transaction<T>(
  stores: readonly StoreName[], mode: IDBTransactionMode, work: (store: (name: StoreName) => IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDatabase();
  const tx = db.transaction([...stores], mode);
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(translate(tx.error ?? new Error('The browser cancelled the operation.')));
  });
  finished.catch(() => undefined);
  try {
    const result = await work((name) => tx.objectStore(name));
    await finished;
    return result;
  } catch (e) {
    try {
      tx.abort();
    } catch {
      // It had already ended.
    }
    throw translate(e);
  }
}

/** Closes the connection. For tests, and before the database is deleted. */
export async function closeDatabase(): Promise<void> {
  const db = await opening?.catch(() => null);
  db?.close();
  opening = null;
}

export async function deleteDatabase(): Promise<void> {
  await closeDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    // Other tabs close their connection when asked, and then it continues.
    request.onblocked = () => undefined;
  });
}
