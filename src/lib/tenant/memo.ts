import "server-only";
import { after } from "next/server";

// In-memory cache for lookups in the business register (src/lib/tenant/registry.ts, secrets.ts).
// Every request goes through the register, so it must be fast and must not take the sites down
// with it:
// - Fresh (younger than freshMs): answered from memory.
// - Stale (younger than staleMs): answered from memory at once, and fetched again after the
//   response, so a change in the register still shows within about a minute on a busy instance.
// - Older, or never fetched: waits for the register.
// - The register fails: the last known value is used, however old, and the error is logged.
//   Only an instance that has never fetched the value has nothing to fall back on.
// Simultaneous requests for the same key share one query. At most MAX_ENTRIES keys are kept (the
// host comes from the request, so unknown hosts must not fill the memory).

type Entry<T> = { value: T; at: number };

const MAX_ENTRIES = 500;

/** Runs the promise after the response when inside a request, otherwise just lets it run */
function inBackground(promise: Promise<unknown>) {
  try {
    after(() => promise);
  } catch {
    // Outside a request (scripts, tests): nothing to wait for
  }
}

export function memo<T>(name: string, { freshMs, staleMs }: { freshMs: number; staleMs: number }) {
  const entries = new Map<string, Entry<T>>();
  const inflight = new Map<string, Promise<T>>();

  function store(key: string, value: T) {
    if (entries.size >= MAX_ENTRIES && !entries.has(key)) entries.clear();
    entries.set(key, { value, at: Date.now() });
  }

  function load(key: string, loader: () => Promise<T>): Promise<T> {
    const running = inflight.get(key);
    if (running) return running;
    const promise = loader()
      .then((value) => {
        store(key, value);
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  }

  return {
    async get(key: string, loader: () => Promise<T>): Promise<T> {
      const hit = entries.get(key);
      const age = hit ? Date.now() - hit.at : Infinity;
      if (hit && age < freshMs) return hit.value;
      if (hit && age < staleMs) {
        inBackground(
          load(key, loader).catch((error) => console.error(`[register] ${name}: refresh failed, keeping last known`, error)),
        );
        return hit.value;
      }
      try {
        return await load(key, loader);
      } catch (error) {
        if (!hit) throw error;
        console.error(`[register] ${name}: lookup failed, using last known`, error);
        return hit.value;
      }
    },
    set: store,
    delete(key: string) {
      entries.delete(key);
    },
  };
}
