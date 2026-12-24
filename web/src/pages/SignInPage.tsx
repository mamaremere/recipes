import { useState, type FormEvent } from 'react'
import { signInWithGoogle, signInWithPassword } from '../lib/auth'

export function SignInPage() {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch {
      setError('Autentificarea nu a reușit. Încearcă din nou.')
      setBusy(false)
    }
  }

  return (
    <div className="signin">
      <h1 className="signin__title">Rețete</h1>
      <p className="signin__lead">Cartea noastră de rețete și lista de cumpărături.</p>
      <button type="button" className="button button--primary" disabled={busy} onClick={() => void run(signInWithGoogle)}>
        Continuă cu Google
      </button>
      {error && (
        <p className="signin__error" role="alert">
          {error}
        </p>
      )}
      {import.meta.env.DEV && <DevSignIn busy={busy} onSubmit={(email, password) => void run(() => signInWithPassword(email, password))} />}
    </div>
  )
}

/** Email sign-in against the local Supabase stack. Never part of a build. */
function DevSignIn({ busy, onSubmit }: { busy: boolean; onSubmit: (email: string, password: string) => void }) {
  const [email, setEmail] = useState(import.meta.env.VITE_DEV_EMAIL ?? '')
  const [password, setPassword] = useState(import.meta.env.VITE_DEV_PASSWORD ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit(email, password)
  }

  return (
    <form className="signin__dev" onSubmit={submit}>
      <p>Doar pentru dezvoltare locală</p>
      <label>
        Email
        <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label>
        Parolă
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      <button type="submit" className="button" disabled={busy}>
        Intră cu email
      </button>
    </form>
  )
}
