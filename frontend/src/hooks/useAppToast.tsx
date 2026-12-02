import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from 'react';
import { Toast, type ToastMessage } from 'primereact/toast';

interface AppToastContextValue {
  show: (message: ToastMessage) => void;
  warn: (detail: string, summary?: string) => void;
  success: (detail: string, summary?: string) => void;
  error: (detail: string, summary?: string) => void;
}

const AppToastContext = createContext<AppToastContextValue | null>(null);

export function AppToastProvider({ children }: { children: ReactNode }) {
  const toastRef = useRef<Toast>(null);

  const show = useCallback((message: ToastMessage) => {
    toastRef.current?.show(message);
  }, []);

  const warn = useCallback(
    (detail: string, summary = 'Warning') => {
      show({ severity: 'warn', summary, detail, life: 4000 });
    },
    [show],
  );

  const success = useCallback(
    (detail: string, summary = 'Success') => {
      show({ severity: 'success', summary, detail, life: 4000 });
    },
    [show],
  );

  const error = useCallback(
    (detail: string, summary = 'Error') => {
      show({ severity: 'error', summary, detail, life: 5000 });
    },
    [show],
  );

  const value = useMemo(() => ({ show, warn, success, error }), [show, warn, success, error]);

  return (
    <AppToastContext.Provider value={value}>
      <Toast ref={toastRef} />
      {children}
    </AppToastContext.Provider>
  );
}

export function useAppToast() {
  const context = useContext(AppToastContext);
  if (!context) {
    throw new Error('useAppToast must be used within AppToastProvider');
  }

  return context;
}
