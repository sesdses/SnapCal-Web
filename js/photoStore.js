/* Meal photo thumbnails in IndexedDB (localStorage would blow the quota). */

const DB_NAME = 'snapcal-photos';
const STORE = 'photos';

let dbPromise = null;

function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) {
          req.result.createObjectStore(STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function withStore(mode, fn) {
  return db().then((database) => new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, mode);
    const store = tx.objectStore(STORE);
    const req = fn(store);
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export function putPhoto(id, dataURL) {
  return withStore('readwrite', (s) => s.put(dataURL, id));
}

export function getPhoto(id) {
  return withStore('readonly', (s) => s.get(id));
}

export function deletePhoto(id) {
  return withStore('readwrite', (s) => s.delete(id));
}

export function clearPhotos() {
  return withStore('readwrite', (s) => s.clear());
}
