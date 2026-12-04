/**
 * Tiny in-process cache with TTL and in-flight de-duplication. Concurrent
 * callers for the same key share one RPC round trip. Survives dev HMR.
 */
interface Entry<T> {
  value?: T;
  expires: number;
  inflight?: Promise<T>;
}

const g = globalThis as unknown as { __hunchCache?: Map<string, Entry<unknown>> };
const store: Map<string, Entry<unknown>> = (g.__hunchCache ??= new Map());

const MAX_ENTRIES = 20_000;

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.value !== undefined && hit.expires > now) return hit.value;
  if (hit?.inflight) return hit.inflight;
  const inflight = fn()
    .then((value) => {
      store.set(key, { value, expires: Date.now() + ttlMs });
      if (store.size > MAX_ENTRIES) {
        // drop the oldest ~10%
        let n = 0;
        for (const k of store.keys()) {
          store.delete(k);
          if (++n > MAX_ENTRIES / 10) break;
        }
      }
      return value;
    })
    .catch((err) => {
      // keep serving a stale value if we have one
      if (hit?.value !== undefined) {
        store.set(key, { value: hit.value, expires: Date.now() + 5_000 });
        return hit.value;
      }
      store.delete(key);
      throw err;
    });
  store.set(key, { value: hit?.value, expires: hit?.expires ?? 0, inflight });
  return inflight;
}

export function invalidate(prefix: string): void {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}

/** Run `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}
