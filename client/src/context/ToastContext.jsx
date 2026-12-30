import { createContext, useCallback, useContext, useState } from 'react';
import { parseApiError } from '../utils/apiError';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type, message, durationMs) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const timeout = durationMs ?? (type === 'error' ? 7000 : 4500);
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => removeToast(id), timeout);
      return id;
    },
    [removeToast]
  );

  const showSuccess = useCallback((msg) => addToast('success', msg), [addToast]);
  const showInfo = useCallback((msg) => addToast('info', msg), [addToast]);
  const showError = useCallback(
    (errOrMsg, fallback) => {
      if (typeof errOrMsg === 'string') {
        addToast('error', errOrMsg);
        return { summary: errOrMsg, fieldErrors: {} };
      }
      const parsed = parseApiError(errOrMsg, fallback);
      addToast('error', parsed.summary);
      return parsed;
    },
    [addToast]
  );

  return (
    <ToastContext.Provider value={{ showSuccess, showInfo, showError, removeToast }}>
      {children}
      <div className="toast-container" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`} role="status">
            <span className="toast-msg">{t.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => removeToast(t.id)}
              aria-label="Close notification"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
