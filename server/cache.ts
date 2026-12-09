export type Cached<T> = {
  value: T;
  fetchedAt: number;
  ageMs: number;
  stale: boolean;
};

type Entry = { value: unknown; fetchedAt: number };

const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<Cached<unknown>>>();

export class UpstreamError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "UpstreamError";
    this.status = status;
  }
}

export async function fetchJson<T>(
  url: string,
  init: RequestInit = {},
  opts: { timeoutMs?: number; attempts?: number } = {}
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 7000;
  const attempts = opts.attempts ?? 2;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          accept: "application/json",
          ...(init.headers || {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        const body = await response.text().catch(() => "");
        throw new UpstreamError(
          `Upstream ${response.status}: ${body.slice(0, 180)}`,
          response.status
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Upstream request failed");
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  staleMs = 6 * 60 * 60 * 1000
): Promise<Cached<T>> {
  const now = Date.now();
  const existing = entries.get(key) as Entry | undefined;
  if (existing && now - existing.fetchedAt < ttlMs) {
    return {
      value: existing.value as T,
      fetchedAt: existing.fetchedAt,
      ageMs: now - existing.fetchedAt,
      stale: false,
    };
  }

  const running = inflight.get(key);
  if (running) return running as Promise<Cached<T>>;

  const promise = (async () => {
    try {
      const value = await load();
      const fetchedAt = Date.now();
      entries.set(key, { value, fetchedAt });
      return { value, fetchedAt, ageMs: 0, stale: false };
    } catch (error) {
      if (existing && Date.now() - existing.fetchedAt < staleMs) {
        return {
          value: existing.value as T,
          fetchedAt: existing.fetchedAt,
          ageMs: Date.now() - existing.fetchedAt,
          stale: true,
        };
      }
      throw error;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, promise as Promise<Cached<unknown>>);
  return promise;
}

export function readCache<T>(key: string): { value: T; fetchedAt: number } | null {
  const entry = entries.get(key);
  return entry ? { value: entry.value as T, fetchedAt: entry.fetchedAt } : null;
}

export function clearCache(prefix?: string) {
  if (!prefix) return entries.clear();
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key);
  }
}
