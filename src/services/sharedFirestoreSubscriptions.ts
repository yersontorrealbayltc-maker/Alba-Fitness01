/**
 * Ref-counted shared Firestore listener hub.
 *
 * Ensures that identical Firestore `onSnapshot` queries consumed by multiple
 * components (e.g., notifications, unread conversations, nutritionLogs,
 * hydrationLogs, userHighlights) share a single underlying listener per key
 * and unsubscribe immediately once the last consumer unmounts.
 */

interface SharedSubscriber<T> {
  onData: (value: T) => void;
  onError?: (error: Error) => void;
}

interface SharedChannelEntry<T> {
  key: string;
  subscribers: Set<SharedSubscriber<T>>;
  unsubscribeSource: (() => void) | null;
  hasValue: boolean;
  lastValue: T | undefined;
}

const activeChannels = new Map<string, SharedChannelEntry<unknown>>();

export function subscribeSharedChannel<T>(
  key: string,
  attach: (
    emit: (value: T) => void,
    emitError: (error: Error) => void
  ) => () => void,
  onData: (value: T) => void,
  onError?: (error: Error) => void
): () => void {
  let entry = activeChannels.get(key) as SharedChannelEntry<T> | undefined;
  const subscriber: SharedSubscriber<T> = { onData, onError };

  if (!entry) {
    entry = {
      key,
      subscribers: new Set<SharedSubscriber<T>>(),
      unsubscribeSource: null,
      hasValue: false,
      lastValue: undefined,
    };
    activeChannels.set(key, entry as SharedChannelEntry<unknown>);
    entry.subscribers.add(subscriber);

    const currentEntry = entry;
    const emit = (value: T) => {
      if (activeChannels.get(key) !== (currentEntry as SharedChannelEntry<unknown>)) {
        return;
      }
      currentEntry.hasValue = true;
      currentEntry.lastValue = value;
      for (const sub of Array.from(currentEntry.subscribers)) {
        sub.onData(value);
      }
    };

    const emitError = (error: Error) => {
      if (activeChannels.get(key) !== (currentEntry as SharedChannelEntry<unknown>)) {
        return;
      }
      for (const sub of Array.from(currentEntry.subscribers)) {
        sub.onError?.(error);
      }
    };

    try {
      currentEntry.unsubscribeSource = attach(emit, emitError);
    } catch (err) {
      activeChannels.delete(key);
      throw err;
    }
  } else {
    entry.subscribers.add(subscriber);
    if (entry.hasValue) {
      onData(entry.lastValue as T);
    }
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;

    const current = activeChannels.get(key) as SharedChannelEntry<T> | undefined;
    if (!current) return;

    current.subscribers.delete(subscriber);
    if (current.subscribers.size === 0) {
      activeChannels.delete(key);
      try {
        current.unsubscribeSource?.();
      } catch {
        // Ignore teardown errors from Firestore unsubscribe
      }
    }
  };
}

export function getActiveSharedSubscriptionKeys(): string[] {
  return Array.from(activeChannels.keys());
}

export function getSharedSubscriptionRefCount(key: string): number {
  return activeChannels.get(key)?.subscribers.size ?? 0;
}

export function resetSharedSubscriptionsForTests(): void {
  for (const entry of Array.from(activeChannels.values())) {
    try {
      entry.unsubscribeSource?.();
    } catch {
      // Ignore cleanup errors during test reset
    }
  }
  activeChannels.clear();
}
