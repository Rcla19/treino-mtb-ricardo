const DB_NAME = 'treino-mtb-db';
const DB_VERSION = 1;

const STORES = {
  athletes: { keyPath: 'id', autoIncrement: true, indexes: [] },
  anamnese: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId'] },
  acompanhamentoMedico: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId'] },
  exames: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId', 'dataColeta'] },
  periodizacao: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId'] },
  checkins: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId', 'data'] },
  treinosExecutados: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId', 'data'] },
  atividadesStrava: { keyPath: 'id', autoIncrement: false, indexes: ['athleteId', 'inicio'] },
  benchmarks: { keyPath: 'id', autoIncrement: true, indexes: ['athleteId'] },
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = ev.target.result;
      for (const [name, cfg] of Object.entries(STORES)) {
        if (db.objectStoreNames.contains(name)) continue;
        const store = db.createObjectStore(name, {
          keyPath: cfg.keyPath,
          autoIncrement: cfg.autoIncrement,
        });
        for (const idx of cfg.indexes) {
          store.createIndex(idx, idx, { unique: false });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(storeName, mode) {
  const db = await openDB();
  return db.transaction(storeName, mode).objectStore(storeName);
}

export async function dbAdd(storeName, value) {
  const store = await tx(storeName, 'readwrite');
  return new Promise((resolve, reject) => {
    const req = store.add(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbPut(storeName, value) {
  const store = await tx(storeName, 'readwrite');
  return new Promise((resolve, reject) => {
    const req = store.put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGet(storeName, key) {
  const store = await tx(storeName, 'readonly');
  return new Promise((resolve, reject) => {
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbDelete(storeName, key) {
  const store = await tx(storeName, 'readwrite');
  return new Promise((resolve, reject) => {
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAll(storeName) {
  const store = await tx(storeName, 'readonly');
  return new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbGetAllByIndex(storeName, indexName, value) {
  const store = await tx(storeName, 'readonly');
  return new Promise((resolve, reject) => {
    const req = store.index(indexName).getAll(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function dbClear(storeName) {
  const store = await tx(storeName, 'readwrite');
  return new Promise((resolve, reject) => {
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function dumpAllStores() {
  const dump = {};
  for (const name of Object.keys(STORES)) {
    dump[name] = await dbGetAll(name);
  }
  return dump;
}

export async function restoreAllStores(dump) {
  for (const name of Object.keys(STORES)) {
    if (!dump[name]) continue;
    await dbClear(name);
    const store = await tx(name, 'readwrite');
    for (const item of dump[name]) {
      store.put(item);
    }
  }
}

export { STORES };
