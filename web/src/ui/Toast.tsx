import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { FAST_MS } from '../lib/durations';

type ToastFn = (text: string, undo?: () => void) => void;
const ToastContext = createContext<ToastFn>(() => undefined);

const SHOWN_MS = 3000;
const UNDO_SHOWN_MS = 5000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The text stays until the notice is out of sight, so it never leaves empty. */
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setOn(false);
    timer.current = setTimeout(() => setToast(null), FAST_MS);
  }, []);
  const show = useCallback<ToastFn>((text, undo) => {
    clearTimeout(timer.current);
    setToast({ text, undo });
    setOn(true);
    timer.current = setTimeout(hide, undo ? UNDO_SHOWN_MS : SHOWN_MS);
  }, [hide]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={on ? 'toast on' : 'toast'} role="status" style={{ pointerEvents: on && toast?.undo ? 'auto' : 'none' }}>
        {toast?.text}
        {toast?.undo && (
          <button type="button" disabled={!on} onClick={() => { hide(); toast.undo!(); }}>Deshacer</button>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
