/**
 * The parts of IndexedDB that `src/utils/indexedDB.ts` and its callers use,
 * kept in memory. Import this module before any `src` module.
 */
type Records = Map<string, unknown>;
const stores = new Map<string, Records>();
let version = 0;

type Handler = ((event: { target: unknown; oldVersion?: number }) => void) | null;

class FakeRequest {
  result: unknown = undefined;
  error: Error | null = null;
  onsuccess: Handler = null;
  onerror: Handler = null;
  onupgradeneeded: Handler = null;
}

function createDatabase() {
  return {
    objectStoreNames: {
      contains: (name: string) => stores.has(name),
      [Symbol.iterator]: () => stores.keys(),
    },
    createObjectStore: (name: string) => void stores.set(name, new Map()),
    deleteObjectStore: (name: string) => void stores.delete(name),
    transaction: createTransaction,
    close: () => {},
  };
}

function createTransaction(_storeName: string) {
  const transaction = {
    oncomplete: null as (() => void) | null,
    onerror: null as (() => void) | null,
    onabort: null as (() => void) | null,
    error: null,
    abort: () => {},
    objectStore: (name: string) => {
      const records = stores.get(name);
      if (!records) throw new Error(`No object store "${name}"`);
      const respond = (getResult: () => unknown) => {
        const request = new FakeRequest();
        pending++;
        queueMicrotask(() => {
          request.result = getResult();
          request.onsuccess?.({ target: request });
          pending--;
          completeWhenIdle();
        });
        return request;
      };
      return {
        get: (key: string) => respond(() => records.get(key)),
        getAll: () => respond(() => [...records.values()]),
        getAllKeys: () => respond(() => [...records.keys()]),
        put: (value: unknown, key: string) =>
          respond(() => void records.set(key, value)),
        delete: (key: string) => respond(() => void records.delete(key)),
        clear: () => respond(() => records.clear()),
        openCursor: () => {
          const entries = [...records];
          const request = new FakeRequest();
          const advance = () =>
            queueMicrotask(() => {
              const entry = entries.shift();
              request.result = entry
                ? { key: entry[0], value: entry[1], continue: advance }
                : null;
              request.onsuccess?.({ target: request });
            });
          advance();
          return request;
        },
      };
    },
  };
  let pending = 0;
  const completeWhenIdle = () =>
    queueMicrotask(() => {
      if (pending === 0) transaction.oncomplete?.();
    });
  return transaction;
}

Object.assign(globalThis, {
  indexedDB: {
    open: (_name: string, requested: number) => {
      const request = new FakeRequest();
      queueMicrotask(() => {
        request.result = createDatabase();
        if (requested > version) {
          const oldVersion = version;
          version = requested;
          request.onupgradeneeded?.({ target: request, oldVersion });
        }
        request.onsuccess?.({ target: request });
      });
      return request;
    },
  },
});

/** What a store holds now, by key. */
export function storedRecords(name: string): Record<string, unknown> {
  return Object.fromEntries(stores.get(name) ?? []);
}

export function clearFakeIndexedDB(): void {
  for (const records of stores.values()) records.clear();
}
