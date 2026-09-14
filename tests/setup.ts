// Minimal shims for jsdom test environment
globalThis.React = { createElement: () => null } as never;

// localStorage is provided by jsdom; ensure availability guard for libs touching it
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  };
}
