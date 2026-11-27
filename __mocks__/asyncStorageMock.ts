const store = new Map<string, string>();

export function __getStore(): Record<string, string> {
  const snapshot: Record<string, string> = {};
  for (const [key, value] of store.entries()) {
    snapshot[key] = value;
  }
  return snapshot;
}

export function __resetStore(): void {
  store.clear();
}

export function __setStore(entries: Record<string, string>): void {
  store.clear();
  for (const [key, value] of Object.entries(entries)) {
    store.set(key, value);
  }
}

const asyncStorageMock = {
  async getItem(key: string): Promise<string | null> {
    return store.has(key) ? (store.get(key) ?? null) : null;
  },

  async setItem(key: string, value: string): Promise<void> {
    store.set(key, String(value));
  },

  async removeItem(key: string): Promise<void> {
    store.delete(key);
  },

  async clear(): Promise<void> {
    store.clear();
  },

  async getAllKeys(): Promise<readonly string[]> {
    return Array.from(store.keys());
  },

  async multiGet(keys: readonly string[]): Promise<readonly [string, string | null][]> {
    return keys.map((key) => [key, store.has(key) ? (store.get(key) ?? null) : null]);
  },

  async multiSet(keyValuePairs: readonly [string, string][]): Promise<void> {
    for (const [key, value] of keyValuePairs) {
      store.set(key, String(value));
    }
  },

  async multiRemove(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      store.delete(key);
    }
  },

  __getStore,
  __resetStore,
  __setStore,
};

export default asyncStorageMock;
