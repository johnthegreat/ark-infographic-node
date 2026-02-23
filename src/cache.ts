export interface CacheEntry {
  contentType: string;
  body: Buffer;
}

let maxSize = 50;
const store = new Map<string, CacheEntry>();

export function initCache(size: number): void {
  maxSize = size;
}

export function cacheGet(key: string): CacheEntry | undefined {
  const entry = store.get(key);
  if (entry === undefined) return undefined;
  // Refresh LRU position
  store.delete(key);
  store.set(key, entry);
  return entry;
}

export function cacheSet(key: string, entry: CacheEntry): void {
  if (store.has(key)) {
    store.delete(key);
  } else if (store.size >= maxSize) {
    // Evict oldest (first inserted)
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }
  store.set(key, entry);
}
