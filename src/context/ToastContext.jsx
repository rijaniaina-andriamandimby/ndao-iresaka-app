import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const dismiss = useCallback((id) => setItems((l) => l.filter((t) => t.id !== id)), [])
  const toast = useCallback((text, opts = {}) => {
    const id = crypto.randomUUID()
    setItems((l) => [...l, { id, text, ...opts }])
    setTimeout(() => dismiss(id), opts.duration ?? 5000)
  }, [dismiss])
  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.type ?? ''}`}>
            {t.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{t.text}</span>
            {t.action && <button onClick={() => { t.action.onClick(); dismiss(t.id) }}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
