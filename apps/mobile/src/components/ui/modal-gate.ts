/**
 * iOS drops a modal that is presented while another one is still being dismissed. The gate holds new
 * modals back until every closing one has finished. A modal removed from the tree never reports its
 * dismissal, so each closing modal also expires after `limit` milliseconds.
 */
export function createModalGate(limit = 600) {
  const waiting = new Set<symbol>();
  const presented = new Set<symbol>();
  const closing = new Map<symbol, ReturnType<typeof setTimeout> | undefined>();
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(listener => listener());
  function settle() {
    if (closing.size) return;
    for (const id of waiting) presented.add(id);
    waiting.clear();
    notify();
  }
  function closed(id: symbol) {
    clearTimeout(closing.get(id));
    if (closing.delete(id)) settle();
  }
  return {
    subscribe(this: void, listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    presented: (id: symbol) => presented.has(id),
    /** Asks to present a modal. The result closes it again. */
    open(id: symbol) {
      waiting.add(id);
      settle();
      return () => {
        waiting.delete(id);
        if (!presented.delete(id)) return;
        closing.set(id, setTimeout(() => closed(id), limit));
        notify();
      };
    },
    /** Holds new modals back while this one plays its exit. Closing it starts the usual wait. */
    leave(id: symbol) {
      if (presented.has(id) && !closing.has(id)) closing.set(id, undefined);
    },
    /** Lets new modals through again when this one comes back before it closed. */
    stay(id: symbol) {
      if (presented.has(id)) closed(id);
    },
    closed,
  };
}
