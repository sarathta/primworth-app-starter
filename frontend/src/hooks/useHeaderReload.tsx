import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

interface HeaderReloadContextValue {
  subscribe: (listener: () => void) => () => void;
  reload: () => void;
}

const HeaderReloadContext = createContext<HeaderReloadContextValue | null>(null);

export function HeaderReloadProvider({ children }: { children: ReactNode }) {
  const listenersRef = useRef<Set<() => void>>(new Set());

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const reload = useCallback(() => {
    listenersRef.current.forEach((listener) => listener());
  }, []);

  const value = useMemo(
    () => ({
      subscribe,
      reload,
    }),
    [subscribe, reload],
  );

  return <HeaderReloadContext.Provider value={value}>{children}</HeaderReloadContext.Provider>;
}

/** Subscribes when a provider exists; no-ops in the starter shell without one. */
export function useHeaderReload(onReload: () => void) {
  const context = useContext(HeaderReloadContext);

  useEffect(() => {
    if (!context) {
      return undefined;
    }
    return context.subscribe(onReload);
  }, [context, onReload]);
}

export function useHeaderReloadAction() {
  const context = useContext(HeaderReloadContext);
  return context?.reload ?? (() => undefined);
}
