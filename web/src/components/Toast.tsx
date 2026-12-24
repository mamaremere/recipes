import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

interface ToastContent {
  message: string
  /** One thing to do about it, such as undoing what was just done. */
  action?: { label: string; run: () => void }
  tone?: 'error'
}

const ToastContext = createContext<(toast: ToastContent) => void>(() => {})

const VISIBLE_MS = 8_000

/** Shows one short message at the bottom of the screen, replacing the one before. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastContent & { id: number }) | null>(null)

  const show = useCallback((content: ToastContent) => setToast({ ...content, id: Date.now() }), [])

  useEffect(() => {
    if (toast === null) return
    const timer = setTimeout(() => setToast(null), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-area" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={toast.tone === 'error' ? 'toast toast--error' : 'toast'}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.run()
                  setToast(null)
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}

/** The message for anything that could not be saved. */
export const NOT_SAVED: ToastContent = {
  message: 'Nu am putut salva. Verifică conexiunea la internet.',
  tone: 'error',
}
