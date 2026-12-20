import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../Icon';
import { Button } from './Button';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Toasts render inside two persistent live regions (polite for status, assertive for errors)
 * that exist before any text is inserted. Success/info auto-dismiss after 5s;
 * errors stay until dismissed.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-3), { id, tone, message }]);
      if (tone !== 'error') window.setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m),
    }),
    [push],
  );

  const render = (t: ToastItem) => (
    <div key={t.id} className={`toast toast--${t.tone}`}>
      <span className="toast__icon">
        <Icon name={t.tone === 'success' ? 'checkCircle' : t.tone === 'error' ? 'alert' : 'info'} />
      </span>
      <span className="toast__msg">{t.message}</span>
      <Button variant="ghost" size="sm" icon="x" aria-label="Закрити сповіщення" onClick={() => dismiss(t.id)} />
    </div>
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toaster">
        <div role="status" aria-live="polite" className="toaster__region">
          {items.filter((t) => t.tone !== 'error').map(render)}
        </div>
        <div role="alert" aria-live="assertive" className="toaster__region">
          {items.filter((t) => t.tone === 'error').map(render)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
