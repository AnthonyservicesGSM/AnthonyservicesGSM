/** Petit coffre du navigateur (IndexedDB) : musiques, dessins, bonhomme de neige. Rien ne part sur internet. */
const NAME = 'salon-des-neiges-coffre', STORES = ['musiques', 'objets'] as const;
type Shelf = (typeof STORES)[number];
let opening: Promise<IDBDatabase> | null = null;
const base = () => (opening ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); };
  r.onerror = () => no(r.error); r.onblocked = () => no(new Error('bloqué'));
}));
const run = async <T>(s: Shelf, mode: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T>) => {
  const db = await base();
  return new Promise<T>((ok, no) => { const t = db.transaction(s, mode), q = f(t.objectStore(s)); t.oncomplete = () => ok(q.result); t.onabort = t.onerror = () => no(t.error ?? q.error); });
};
/** toutes ces fonctions rejettent si le navigateur refuse d'enregistrer (navigation privée, mémoire pleine) */
export const vault = {
  all: <T>(s: Shelf) => run<T[]>(s, 'readonly', (o) => o.getAll() as IDBRequest<T[]>),
  get: <T>(s: Shelf, k: string) => run<T | undefined>(s, 'readonly', (o) => o.get(k) as IDBRequest<T | undefined>),
  put: (s: Shelf, k: string, v: unknown) => run(s, 'readwrite', (o) => o.put(v, k)),
  drop: (s: Shelf, k: string) => run(s, 'readwrite', (o) => o.delete(k)),
};
