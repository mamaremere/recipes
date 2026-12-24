import { Link, Outlet, ScrollRestoration } from 'react-router'
import { signOut } from '../lib/auth'

/** The frame every signed-in screen sits in. */
export function Shell() {
  return (
    <>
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
      <ScrollRestoration />
    </>
  )
}
