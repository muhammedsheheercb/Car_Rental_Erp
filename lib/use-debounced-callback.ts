"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

export const SEARCH_DEBOUNCE_MS = 300;

export function canonicalQuery(searchParams: URLSearchParams): string {
  const sorted = new URLSearchParams(searchParams.toString());
  sorted.sort();
  return sorted.toString();
}

export function hasSearchParamChanges(
  current: URLSearchParams,
  updates: Record<string, string>,
  defaults?: Record<string, string>,
): boolean {
  for (const [key, rawValue] of Object.entries(updates)) {
    const normalized = rawValue.trim();
    const defaultValue = defaults?.[key] ?? "";
    const effectiveNext = normalized === defaultValue ? "" : normalized;
    const effectiveCurrent = (current.get(key) ?? "").trim();
    if (effectiveNext !== effectiveCurrent) return true;
  }
  return false;
}

type UrlSyncGuard = {
  markDispatched: (key: string) => void;
  shouldSyncFromUrl: (urlKey: string, isDebouncePending: boolean) => boolean;
  reset: () => void;
};

export function createUrlSyncGuard(): UrlSyncGuard {
  let pendingTarget: string | null = null;
  const recentDispatched = new Set<string>();

  const reset = () => {
    pendingTarget = null;
    recentDispatched.clear();
  };

  return {
    markDispatched(key: string) {
      pendingTarget = key;
      recentDispatched.add(key);
    },
    shouldSyncFromUrl(urlKey: string, isDebouncePending: boolean) {
      if (isDebouncePending) return false;
      if (pendingTarget !== null) {
        if (urlKey === pendingTarget) {
          reset();
          return false;
        }
        if (recentDispatched.has(urlKey)) {
          return false;
        }
        reset();
        return true;
      }
      return true;
    },
    reset,
  };
}

export function useDebouncedCallback<TArgs extends unknown[]>(
  callback: (...args: TArgs) => void,
  delayMs = SEARCH_DEBOUNCE_MS,
) {
  const callbackRef = useRef(callback);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const isPending = useCallback(() => timerRef.current !== null, []);

  const run = useCallback(
    (...args: TArgs) => {
      cancel();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        callbackRef.current(...args);
      }, delayMs);
    },
    [cancel, delayMs],
  );

  useEffect(() => cancel, [cancel]);

  return useMemo(() => ({ run, cancel, isPending }), [cancel, isPending, run]);
}
