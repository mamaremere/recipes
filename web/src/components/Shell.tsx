import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { signOut } from '../lib/auth'
import { useListSync, useShoppingList } from '../lib/list'
import { ToastProvider } from './Toast'

/** The frame every signed-in screen sits in. */
export function Shell() {
  // Held here, not on the list screen, so ticks from the other phone arrive on any screen.
  useListSync()
  const { view } = useShoppingList()
  const onList = useLocation().pathname.startsWith('/lista')
  const toBuy = view?.openCount ?? 0

  return (
    <ToastProvider>
      <header className="topbar">
        <Link to="/" className="topbar__title">
          Rețete
        </Link>
        <button type="button" className="topbar__action" onClick={() => void signOut()}>
          Ieși din cont
        </button>
      </header>
      <main className="page">
        <Outlet />
      </main>
      {/* At the bottom, where a thumb reaches it with the phone in one hand. */}
      <nav className="tabs" aria-label="Secțiuni">
        <Link to="/" className="tabs__tab" aria-current={onList ? undefined : 'page'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Zm0 13a3 3 0 0 1 3-3h11M9 8h6" />
          </svg>
          Rețete
        </Link>
        <Link to="/lista" className="tabs__tab" aria-current={onList ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" />
          </svg>
          Listă
          {toBuy > 0 && (
            <span className="tabs__badge">
              {toBuy}
              <span className="visually-hidden"> de cumpărat</span>
            </span>
          )}
        </Link>
      </nav>
      <ScrollRestoration />
    </ToastProvider>
  )
}
