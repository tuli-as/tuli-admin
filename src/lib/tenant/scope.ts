import { AsyncLocalStorage } from "node:async_hooks";

// The business for code that runs outside a request or inside a cache (see context.ts). Kept in
// its own module without Next imports, so scripts and src/db can use it too.

const scope = new AsyncLocalStorage<string>();

export function runWithTenant<T>(id: string, fn: () => T): T {
  return scope.run(id, fn);
}

export function scopedTenantId(): string | undefined {
  return scope.getStore();
}
